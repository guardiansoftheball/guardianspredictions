package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"socialpredict/handlers/comments"
	dusers "socialpredict/internal/domain/users"
	authsvc "socialpredict/internal/service/auth"
	"socialpredict/models/modelstesting"

	"github.com/gorilla/mux"
)

// fakeAuth resolves the user named in the X-Test-User header.
type fakeAuth struct{}

func (fakeAuth) CurrentUser(r *http.Request) (*dusers.User, *authsvc.AuthError) {
	name := r.Header.Get("X-Test-User")
	if name == "" {
		return nil, &authsvc.AuthError{Kind: authsvc.ErrorKindMissingToken}
	}
	user := &dusers.User{Username: name, UserType: "REGULAR"}
	switch name {
	case "admin":
		user.UserType = "ADMIN"
	case "mod":
		user.UserType = "MODERATOR"
		user.ModeratorStatus = dusers.ModeratorStatusActive
	case "suspendedmod":
		user.UserType = "MODERATOR"
		user.ModeratorStatus = dusers.ModeratorStatusSuspended
	}
	return user, nil
}

func (f fakeAuth) RequireUser(r *http.Request) (*dusers.User, *authsvc.AuthError) {
	return f.CurrentUser(r)
}

func (f fakeAuth) RequireAdmin(r *http.Request) (*dusers.User, *authsvc.AuthError) {
	user, err := f.CurrentUser(r)
	if err != nil {
		return nil, err
	}
	if user.UserType != "ADMIN" {
		return nil, &authsvc.AuthError{Kind: authsvc.ErrorKindAdminRequired}
	}
	return user, nil
}

func newTestRouter(t *testing.T) *mux.Router {
	t.Helper()
	db := modelstesting.NewFakeDB(t)
	for _, name := range []string{"admin", "bob", "carol"} {
		user := modelstesting.GenerateUser(name, 0)
		if err := db.Create(&user).Error; err != nil {
			t.Fatalf("create user: %v", err)
		}
	}
	market := modelstesting.GenerateMarket(1, "admin")
	if err := db.Create(&market).Error; err != nil {
		t.Fatalf("create market: %v", err)
	}

	h := NewHandler(comments.NewService(db, time.Now), fakeAuth{})
	router := mux.NewRouter()
	router.HandleFunc("/v0/markets/{id}/comments", h.ListMarketComments).Methods("GET")
	router.HandleFunc("/v0/markets/{id}/comments", h.CreateMarketComment).Methods("POST")
	router.HandleFunc("/v0/comments/{id}", h.DeleteComment).Methods("DELETE")
	router.HandleFunc("/v0/comments/{id}/like", h.ToggleCommentLike).Methods("POST")
	router.HandleFunc("/v0/comments/{id}/report", h.ReportComment).Methods("POST")
	router.HandleFunc("/v0/admin/comments", h.AdminListComments).Methods("GET")
	router.HandleFunc("/v0/admin/comments/{id}", h.AdminModerateComment).Methods("PATCH")
	router.HandleFunc("/v0/admin/users/{username}/comment-mute", h.AdminSetCommentMute).Methods("PUT")
	router.HandleFunc("/v0/admin/comment-mutes", h.AdminListCommentMutes).Methods("GET")
	return router
}

type envelope struct {
	OK      bool            `json:"ok"`
	Reason  string          `json:"reason"`
	Result  json.RawMessage `json:"result"`
	Details map[string]any  `json:"details"`
}

func call(t *testing.T, router *mux.Router, method, path, user, body string) (int, envelope) {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if user != "" {
		req.Header.Set("X-Test-User", user)
	}
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	var env envelope
	if err := json.Unmarshal(rec.Body.Bytes(), &env); err != nil {
		t.Fatalf("%s %s: decode %q: %v", method, path, rec.Body.String(), err)
	}
	return rec.Code, env
}

func TestCommentHTTPFlow(t *testing.T) {
	router := newTestRouter(t)

	if code, env := call(t, router, "POST", "/v0/markets/1/comments", "", `{"body":"hola"}`); code != http.StatusUnauthorized || env.OK {
		t.Fatalf("anonymous post = %d %+v", code, env)
	}

	code, env := call(t, router, "POST", "/v0/markets/1/comments", "bob", `{"body":"mirá https://spam.com"}`)
	if code != http.StatusBadRequest || env.Details["code"] != "LINKS_NOT_ALLOWED" {
		t.Fatalf("link post = %d %+v", code, env)
	}

	code, env = call(t, router, "POST", "/v0/markets/1/comments", "bob", `{"body":"Va a ganar el local"}`)
	if code != http.StatusCreated {
		t.Fatalf("create = %d %+v", code, env)
	}
	var created commentResponse
	_ = json.Unmarshal(env.Result, &created)

	code, env = call(t, router, "POST", "/v0/markets/1/comments", "bob", `{"body":"otra"}`)
	if code != http.StatusTooManyRequests || env.Details["code"] != "RATE_LIMITED" {
		t.Fatalf("rate limited post = %d %+v", code, env)
	}

	path := "/v0/comments/" + strconv.FormatInt(created.ID, 10)
	if code, _ = call(t, router, "POST", path+"/like", "carol", ""); code != http.StatusOK {
		t.Fatalf("like = %d", code)
	}

	code, env = call(t, router, "GET", "/v0/markets/1/comments?sort=top", "carol", "")
	var list listResponse
	_ = json.Unmarshal(env.Result, &list)
	if code != http.StatusOK || list.Total != 1 || !list.Comments[0].LikedByMe || list.Comments[0].Likes != 1 {
		t.Fatalf("list = %d %+v", code, list)
	}

	if code, _ = call(t, router, "POST", path+"/report", "carol", `{"reason":"spam"}`); code != http.StatusOK {
		t.Fatalf("report = %d", code)
	}
	if code, _ = call(t, router, "GET", "/v0/admin/comments", "carol", ""); code != http.StatusForbidden {
		t.Fatalf("non-admin queue = %d", code)
	}
	code, env = call(t, router, "GET", "/v0/admin/comments?status=reported", "admin", "")
	var queue []moderationItemResponse
	_ = json.Unmarshal(env.Result, &queue)
	if code != http.StatusOK || len(queue) != 1 || queue[0].Reports[0].Reason != "spam" {
		t.Fatalf("queue = %d %+v", code, queue)
	}

	if code, _ = call(t, router, "PATCH", "/v0/admin/comments/"+strconv.FormatInt(created.ID, 10), "admin", `{"action":"hide"}`); code != http.StatusOK {
		t.Fatalf("hide = %d", code)
	}
	code, env = call(t, router, "GET", "/v0/markets/1/comments", "", "")
	_ = json.Unmarshal(env.Result, &list)
	if code != http.StatusOK || list.Total != 0 {
		t.Fatalf("list after hide = %d %+v", code, list)
	}

	if code, _ = call(t, router, "PUT", "/v0/admin/users/bob/comment-mute", "admin", `{"days":7,"reason":"spam"}`); code != http.StatusOK {
		t.Fatalf("mute = %d", code)
	}
	code, env = call(t, router, "POST", "/v0/markets/1/comments", "bob", `{"body":"volví"}`)
	if code != http.StatusForbidden || env.Details["code"] != "MUTED" {
		t.Fatalf("muted post = %d %+v", code, env)
	}

	if code, _ = call(t, router, "DELETE", path, "carol", ""); code != http.StatusForbidden {
		t.Fatalf("delete by other user = %d", code)
	}
	if code, _ = call(t, router, "GET", "/v0/markets/abc/comments", "", ""); code != http.StatusBadRequest {
		t.Fatalf("bad market id = %d", code)
	}
}

func TestModerationQueueAccess(t *testing.T) {
	router := newTestRouter(t)
	code, _ := call(t, router, "POST", "/v0/markets/1/comments", "bob", `{"body":"hola"}`)
	if code != http.StatusCreated && code != http.StatusOK {
		t.Fatalf("create comment: status %d", code)
	}
	if code, _ := call(t, router, "POST", "/v0/comments/1/report", "carol", `{"reason":"spam"}`); code != http.StatusOK {
		t.Fatalf("report: status %d", code)
	}

	for user, want := range map[string]int{
		"admin":        http.StatusOK,
		"mod":          http.StatusOK,
		"suspendedmod": http.StatusForbidden,
		"bob":          http.StatusForbidden,
	} {
		if code, _ := call(t, router, "GET", "/v0/admin/comments", user, ""); code != want {
			t.Errorf("%s list queue: status %d, want %d", user, code, want)
		}
	}

	if code, _ := call(t, router, "PATCH", "/v0/admin/comments/1", "mod", `{"action":"hide"}`); code != http.StatusOK {
		t.Fatalf("moderator hide: status %d", code)
	}
}

func TestPermanentMuteAndMuteList(t *testing.T) {
	router := newTestRouter(t)

	code, env := call(t, router, "PUT", "/v0/admin/users/bob/comment-mute", "mod", `{"permanent":true,"reason":"spam"}`)
	if code != http.StatusOK {
		t.Fatalf("permanent mute: status %d", code)
	}
	var muted struct {
		Permanent  bool    `json:"permanent"`
		MutedUntil *string `json:"mutedUntil"`
	}
	_ = json.Unmarshal(env.Result, &muted)
	if !muted.Permanent || muted.MutedUntil != nil {
		t.Fatalf("permanent mute response = %+v", muted)
	}
	if code, _ := call(t, router, "PUT", "/v0/admin/users/carol/comment-mute", "admin", `{"days":7}`); code != http.StatusOK {
		t.Fatalf("7 day mute: status %d", code)
	}
	if code, _ := call(t, router, "POST", "/v0/markets/1/comments", "bob", `{"body":"hola"}`); code != http.StatusForbidden {
		t.Fatalf("muted user comment: status %d, want 403", code)
	}

	code, env = call(t, router, "GET", "/v0/admin/comment-mutes", "mod", "")
	if code != http.StatusOK {
		t.Fatalf("list mutes: status %d", code)
	}
	var list []struct {
		Username  string `json:"username"`
		Permanent bool   `json:"permanent"`
	}
	_ = json.Unmarshal(env.Result, &list)
	got := map[string]bool{}
	for _, m := range list {
		got[m.Username] = m.Permanent
	}
	if len(list) != 2 || !got["bob"] || got["carol"] {
		t.Fatalf("mute list = %+v", list)
	}
	if code, _ := call(t, router, "GET", "/v0/admin/comment-mutes", "bob", ""); code != http.StatusForbidden {
		t.Fatalf("regular user list mutes: status %d", code)
	}

	if code, _ := call(t, router, "PUT", "/v0/admin/users/bob/comment-mute", "mod", `{"days":0}`); code != http.StatusOK {
		t.Fatalf("unmute: status %d", code)
	}
	_, env = call(t, router, "GET", "/v0/admin/comment-mutes", "mod", "")
	_ = json.Unmarshal(env.Result, &list)
	if len(list) != 1 || list[0].Username != "carol" {
		t.Fatalf("after unmute list = %+v", list)
	}
}
