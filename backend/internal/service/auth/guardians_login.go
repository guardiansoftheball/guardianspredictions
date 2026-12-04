package auth

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"

	"socialpredict/handlers"
	"socialpredict/models"

	"github.com/golang-jwt/jwt/v4"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Guardians ID (Estable) access tokens are RS256 JWTs. Their public keys are
// published as a JWKS, so the backend can verify them without a shared secret.
const (
	defaultEstableJWKSURL = "https://api.estable.dev/.well-known/jwks.json"
	defaultEstableIssuer  = "https://estable.dev"

	claimEstableUserID = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"
	claimEstableEmail  = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress"
	claimEstableRole   = "http://schemas.microsoft.com/ws/2008/06/identity/claims/role"

	estableStandardRole = "Standard"
	jwksCacheTTL        = time.Hour
)

// GuardiansLoginConfig controls which Estable environment tokens are accepted.
type GuardiansLoginConfig struct {
	JWKSURL               string
	Issuer                string
	InitialAccountBalance int64
}

// GuardiansLoginConfigFromEnv reads ESTABLE_JWKS_URL and ESTABLE_ISSUER, falling
// back to the Estable dev environment.
func GuardiansLoginConfigFromEnv(initialAccountBalance int64) GuardiansLoginConfig {
	cfg := GuardiansLoginConfig{
		JWKSURL:               strings.TrimSpace(os.Getenv("ESTABLE_JWKS_URL")),
		Issuer:                strings.TrimSpace(os.Getenv("ESTABLE_ISSUER")),
		InitialAccountBalance: initialAccountBalance,
	}
	if cfg.JWKSURL == "" {
		cfg.JWKSURL = defaultEstableJWKSURL
	}
	if cfg.Issuer == "" {
		cfg.Issuer = defaultEstableIssuer
	}
	return cfg
}

type guardiansLoginRequest struct {
	AccessToken string `json:"accessToken"`
}

// GuardiansLoginHandler exchanges a Guardians ID (Estable) access token for a
// regular SocialPredict token. The first login creates the local user.
func GuardiansLoginHandler(db *gorm.DB, cfg GuardiansLoginConfig, jwtSigningKey []byte) http.HandlerFunc {
	keys := newJWKSCache(cfg.JWKSURL)
	key := cloneJWTKey(jwtSigningKey)

	return func(w http.ResponseWriter, r *http.Request) {
		var req guardiansLoginRequest
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&req); err != nil || strings.TrimSpace(req.AccessToken) == "" {
			_ = writeLoginFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
			return
		}
		if db == nil || len(key) == 0 {
			_ = writeLoginFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
			return
		}

		identity, err := verifyEstableToken(r.Context(), keys, cfg.Issuer, strings.TrimSpace(req.AccessToken))
		if err != nil {
			_ = writeLoginFailure(w, http.StatusUnauthorized, handlers.ReasonAuthorizationDenied)
			return
		}

		user, err := findOrCreateEstableUser(r.Context(), db, identity, cfg.InitialAccountBalance)
		if err != nil {
			_ = writeLoginFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
			return
		}

		tokenString, err := generateJWT(user.Username, key)
		if err != nil {
			_ = writeLoginFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
			return
		}

		_ = handlers.WriteResult(w, http.StatusOK, loginResponse{
			Token:              tokenString,
			Username:           user.Username,
			UserType:           user.UserType,
			ModeratorStatus:    user.ModeratorStatus,
			MustChangePassword: false,
		})
	}
}

type estableIdentity struct {
	ID    string
	Email string
}

func verifyEstableToken(ctx context.Context, keys *jwksCache, issuer, tokenString string) (estableIdentity, error) {
	parse := func(forceRefresh bool) (*jwt.Token, error) {
		return jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
			if _, ok := token.Method.(*jwt.SigningMethodRSA); !ok {
				return nil, fmt.Errorf("unexpected signing method %v", token.Header["alg"])
			}
			kid, _ := token.Header["kid"].(string)
			return keys.key(ctx, kid, forceRefresh)
		})
	}

	token, err := parse(false)
	if err != nil {
		// The signing key may have rotated since it was cached.
		token, err = parse(true)
	}
	if err != nil || !token.Valid {
		return estableIdentity{}, errors.New("invalid token")
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return estableIdentity{}, errors.New("invalid claims")
	}
	if !claims.VerifyIssuer(issuer, true) || !claims.VerifyAudience(issuer, true) {
		return estableIdentity{}, errors.New("unexpected issuer or audience")
	}
	if role, _ := claims[claimEstableRole].(string); role != estableStandardRole {
		return estableIdentity{}, errors.New("role not allowed")
	}

	id, _ := claims[claimEstableUserID].(string)
	email, _ := claims[claimEstableEmail].(string)
	if strings.TrimSpace(id) == "" {
		return estableIdentity{}, errors.New("missing user id")
	}
	return estableIdentity{ID: id, Email: strings.ToLower(strings.TrimSpace(email))}, nil
}

func findOrCreateEstableUser(ctx context.Context, db *gorm.DB, identity estableIdentity, initialBalance int64) (*models.User, error) {
	var user models.User
	err := db.WithContext(ctx).Where("estable_id = ?", identity.ID).First(&user).Error
	if err == nil {
		return &user, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	created, err := createEstableUser(ctx, db, identity, initialBalance)
	if err != nil {
		// A concurrent first login may have created it already.
		if retryErr := db.WithContext(ctx).Where("estable_id = ?", identity.ID).First(&user).Error; retryErr == nil {
			return &user, nil
		}
		return nil, err
	}
	return created, nil
}

func createEstableUser(ctx context.Context, db *gorm.DB, identity estableIdentity, initialBalance int64) (*models.User, error) {
	tx := db.WithContext(ctx)

	username, err := uniqueValue(tx, "username", usernameBase(identity.Email))
	if err != nil {
		return nil, err
	}
	displayName, err := uniqueValue(tx, "display_name", username)
	if err != nil {
		return nil, err
	}

	// Email is unique locally; fall back to a placeholder if a local-only
	// account already uses it, so the two accounts never get merged silently.
	email := identity.Email
	if email == "" || valueTaken(tx, "email", email) {
		email = fmt.Sprintf("estable-%s@guardians.local", identity.ID)
	}

	password, err := randomHex(24)
	if err != nil {
		return nil, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	apiKey, err := randomHex(16)
	if err != nil {
		return nil, err
	}

	estableID := identity.ID
	user := models.User{
		PublicUser: models.PublicUser{
			Username:              username,
			DisplayName:           displayName,
			UserType:              "REGULAR",
			InitialAccountBalance: initialBalance,
			AccountBalance:        initialBalance,
			PersonalEmoji:         "😀",
		},
		PrivateUser: models.PrivateUser{
			Email:    email,
			APIKey:   apiKey,
			Password: string(hash),
		},
		MustChangePassword:  false,
		EstableID:           &estableID,
		ModeratorGovernance: models.ModeratorGovernance{ModeratorStatus: "none"},
	}
	if err := tx.Create(&user).Error; err != nil {
		return nil, err
	}
	// The column defaults to true and GORM skips zero values on insert; Guardians
	// users never have a local password to change.
	if err := tx.Model(&user).Update("must_change_password", false).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

var nonUsernameChars = regexp.MustCompile(`[^a-z0-9]`)

// usernameBase derives a lowercase alphanumeric username from the email's local part.
func usernameBase(email string) string {
	local := email
	if at := strings.Index(local, "@"); at >= 0 {
		local = local[:at]
	}
	if plus := strings.Index(local, "+"); plus >= 0 {
		local = local[:plus]
	}
	base := nonUsernameChars.ReplaceAllString(strings.ToLower(local), "")
	if len(base) > 20 {
		base = base[:20]
	}
	if len(base) < 3 {
		base = "fan" + base
	}
	return base
}

func valueTaken(tx *gorm.DB, column, value string) bool {
	var count int64
	tx.Model(&models.User{}).Unscoped().Where(column+" = ?", value).Count(&count)
	return count > 0
}

func uniqueValue(tx *gorm.DB, column, base string) (string, error) {
	if !valueTaken(tx, column, base) {
		return base, nil
	}
	for i := 2; i < 10000; i++ {
		candidate := fmt.Sprintf("%s%d", base, i)
		if !valueTaken(tx, column, candidate) {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("could not find a free %s for %q", column, base)
}

func randomHex(n int) (string, error) {
	buf := make([]byte, n)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

// jwksCache fetches and caches the RSA public keys of a JWKS endpoint.
type jwksCache struct {
	url       string
	client    *http.Client
	mu        sync.Mutex
	keys      map[string]*rsa.PublicKey
	fetchedAt time.Time
}

func newJWKSCache(url string) *jwksCache {
	return &jwksCache{url: url, client: &http.Client{Timeout: 10 * time.Second}}
}

func (c *jwksCache) key(ctx context.Context, kid string, forceRefresh bool) (*rsa.PublicKey, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	if forceRefresh || c.keys == nil || time.Since(c.fetchedAt) > jwksCacheTTL {
		if err := c.refresh(ctx); err != nil {
			return nil, err
		}
	}
	if k, ok := c.keys[kid]; ok {
		return k, nil
	}
	// Estable publishes keys without a kid; accept the only key in that case.
	if kid == "" && len(c.keys) == 1 {
		for _, k := range c.keys {
			return k, nil
		}
	}
	return nil, fmt.Errorf("no signing key for kid %q", kid)
}

func (c *jwksCache) refresh(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url, nil)
	if err != nil {
		return err
	}
	res, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("jwks fetch failed: %s", res.Status)
	}

	var body struct {
		Keys []struct {
			Kty string  `json:"kty"`
			Kid *string `json:"kid"`
			N   string  `json:"n"`
			E   string  `json:"e"`
		} `json:"keys"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&body); err != nil {
		return err
	}

	keys := make(map[string]*rsa.PublicKey)
	for _, k := range body.Keys {
		if k.Kty != "RSA" {
			continue
		}
		pub, err := rsaKeyFromJWK(k.N, k.E)
		if err != nil {
			continue
		}
		kid := ""
		if k.Kid != nil {
			kid = *k.Kid
		}
		keys[kid] = pub
	}
	if len(keys) == 0 {
		return errors.New("jwks has no usable RSA keys")
	}
	c.keys = keys
	c.fetchedAt = time.Now()
	return nil
}

func rsaKeyFromJWK(n, e string) (*rsa.PublicKey, error) {
	nBytes, err := base64.RawURLEncoding.DecodeString(n)
	if err != nil {
		return nil, err
	}
	eBytes, err := base64.RawURLEncoding.DecodeString(e)
	if err != nil {
		return nil, err
	}
	exponent := new(big.Int).SetBytes(eBytes)
	if !exponent.IsInt64() || exponent.Int64() > 1<<31-1 {
		return nil, errors.New("invalid exponent")
	}
	return &rsa.PublicKey{N: new(big.Int).SetBytes(nBytes), E: int(exponent.Int64())}, nil
}
