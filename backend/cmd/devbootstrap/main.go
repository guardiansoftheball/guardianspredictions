package main

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	appruntime "socialpredict/internal/app/runtime"
	"socialpredict/models"
	"socialpredict/setup"

	"gorm.io/gorm"
)

const (
	defaultPassword  = "password"
	defaultUserCount = 10
	defaultPrefix    = "testuser"
)

type bootstrapUser struct {
	username        string
	displayName     string
	email           string
	apiKey          string
	userType        string
	moderatorStatus string
	emoji           string
	description     string
}

type bootstrapMarket struct {
	title       string
	description string
	tagSlug     string
	tagName     string
	tagColorKey string
}

type bootstrapMarketGroup struct {
	title       string
	description string
	answers     []string
	tagSlug     string
	tagName     string
	tagColorKey string
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "dev bootstrap failed: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	appEnv := strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV")))
	// DEMO_SEED=true is an explicit opt-in for demo servers (e.g. a staging
	// deploy someone wants to click through); never set it on a real site.
	demoSeed := strings.EqualFold(strings.TrimSpace(os.Getenv("DEMO_SEED")), "true")
	if appEnv != "development" && !demoSeed {
		return fmt.Errorf("refusing to run outside APP_ENV=development (set DEMO_SEED=true to seed a demo server); current APP_ENV=%q", appEnv)
	}

	password := envString("DEV_BOOTSTRAP_PASSWORD", defaultPassword)
	count, err := envInt("DEV_BOOTSTRAP_USER_COUNT", defaultUserCount)
	if err != nil {
		return err
	}
	prefix := envString("DEV_BOOTSTRAP_USER_PREFIX", defaultPrefix)

	dbCfg, err := appruntime.LoadDBConfigFromEnv()
	if err != nil {
		return err
	}
	db, err := appruntime.InitDB(dbCfg, appruntime.PostgresFactory{})
	if err != nil {
		return err
	}
	defer func() {
		_ = appruntime.CloseDB(db)
	}()

	config, err := appruntime.LoadConfigService(setup.EmbeddedSource{})
	if err != nil {
		return err
	}
	initialBalance := config.Economics().User.InitialAccountBalance
	maximumDebtAllowed := config.Economics().User.MaximumDebtAllowed

	users := []bootstrapUser{
		{
			username:        "admin",
			displayName:     "Dev Admin",
			email:           "admin+dev@example.com",
			apiKey:          "dev-admin-api-key",
			userType:        "ADMIN",
			moderatorStatus: "none",
			emoji:           "NONE",
			description:     "Development admin user",
		},
	}
	for i := 1; i <= count; i++ {
		username := fmt.Sprintf("%s%02d", prefix, i)
		userType := "REGULAR"
		moderatorStatus := "none"
		if i == 1 {
			userType = "MODERATOR"
			moderatorStatus = "active"
		}
		users = append(users, bootstrapUser{
			username:        username,
			displayName:     fmt.Sprintf("Dev %s User %02d", prefix, i),
			email:           fmt.Sprintf("%s%02d@example.com", prefix, i),
			apiKey:          fmt.Sprintf("dev-%s%02d-api-key", prefix, i),
			userType:        userType,
			moderatorStatus: moderatorStatus,
			emoji:           "😀",
			description:     "Development test user",
		})
	}

	if err := db.Transaction(func(tx *gorm.DB) error {
		for _, user := range users {
			if err := upsertBootstrapUser(tx, user, password, initialBalance); err != nil {
				return err
			}
		}

		if err := upsertBootstrapMarkets(tx, prefix, config.Economics().MarketCreation.InitialMarketProbability); err != nil {
			return err
		}
		if err := upsertBootstrapMarketGroups(tx, prefix, config.Economics().MarketCreation.InitialMarketProbability); err != nil {
			return err
		}
		return expireBootstrapMarketDiscoverySnapshots(tx)
	}); err != nil {
		return err
	}

	fmt.Printf("Development bootstrap complete.\n")
	fmt.Printf("Password: %s\n", password)
	fmt.Printf("Admin: admin\n")
	fmt.Printf("Users: %s01 through %s%02d\n", prefix, prefix, count)
	fmt.Printf("Moderator fixture: %s01\n", prefix)
	fmt.Printf("Markets: 3 Liga Profesional / Copa Argentina binary markets owned by %s01\n", prefix)
	fmt.Printf("Market Groups: 16 groups across Liga Profesional, Copa Argentina and Supercopa Argentina\n")
	fmt.Printf("Tags: Liga Profesional, Copa Argentina, Supercopa Argentina\n")
	fmt.Printf("InitialAccountBalance: %d\n", initialBalance)
	fmt.Printf("CreditAvailableBeforeBets: %d\n", initialBalance+maximumDebtAllowed)
	fmt.Printf("MustChangePassword: false\n")
	return nil
}

func expireBootstrapMarketDiscoverySnapshots(db *gorm.DB) error {
	now := time.Now().UTC()
	return db.Model(&models.AnalyticsReadModelSnapshot{}).
		Where("snapshot_key LIKE ?", "market_discovery:%").
		Updates(map[string]any{
			"is_stale":        true,
			"stale_reason":    "dev_bootstrap",
			"marked_stale_at": now,
			"generated_at":    now.Add(-24 * time.Hour),
		}).Error
}

func upsertBootstrapUser(db *gorm.DB, seed bootstrapUser, password string, initialBalance int64) error {
	moderatorStatus := strings.TrimSpace(seed.moderatorStatus)
	if moderatorStatus == "" {
		moderatorStatus = "none"
	}
	user := models.User{
		PublicUser: models.PublicUser{
			Username:              seed.username,
			DisplayName:           seed.displayName,
			UserType:              seed.userType,
			InitialAccountBalance: initialBalance,
			AccountBalance:        initialBalance,
			PersonalEmoji:         seed.emoji,
			Description:           seed.description,
		},
		PrivateUser: models.PrivateUser{
			Email:  seed.email,
			APIKey: seed.apiKey,
		},
		ModeratorGovernance: models.ModeratorGovernance{
			ModeratorStatus: moderatorStatus,
		},
		MustChangePassword: false,
	}
	if err := user.HashPassword(password); err != nil {
		return fmt.Errorf("hash password for %s: %w", seed.username, err)
	}

	var existing models.User
	err := db.Where("username = ?", seed.username).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if err := db.Create(&user).Error; err != nil {
			return fmt.Errorf("create %s: %w", seed.username, err)
		}
		if err := db.Model(&models.User{}).Where("username = ?", seed.username).Update("must_change_password", false).Error; err != nil {
			return fmt.Errorf("clear password-change flag for %s: %w", seed.username, err)
		}
		fmt.Printf("created %s (%s)\n", seed.username, seed.userType)
		return nil
	}
	if err != nil {
		return fmt.Errorf("load %s: %w", seed.username, err)
	}

	updates := map[string]any{
		"display_name":            seed.displayName,
		"user_type":               seed.userType,
		"initial_account_balance": initialBalance,
		"account_balance":         initialBalance,
		"personal_emoji":          seed.emoji,
		"description":             seed.description,
		"email":                   seed.email,
		"api_key":                 seed.apiKey,
		"password":                user.Password,
		"must_change_password":    false,
		"moderator_status":        moderatorStatus,
	}
	if err := db.Model(&models.User{}).Where("username = ?", seed.username).Updates(updates).Error; err != nil {
		return fmt.Errorf("update %s: %w", seed.username, err)
	}
	fmt.Printf("updated %s (%s)\n", seed.username, seed.userType)
	return nil
}

func upsertBootstrapMarkets(db *gorm.DB, prefix string, initialProbability float64) error {
	if initialProbability == 0 {
		initialProbability = 0.5
	}
	owner := fmt.Sprintf("%s01", prefix)
	markets := []bootstrapMarket{
		{
			title:       "¿River sale campeón de la Liga Profesional 2026?",
			description: "Se resuelve en SÍ si River Plate termina primero en la tabla anual de la Liga Profesional 2026.",
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "¿Habrá más de 2.5 goles en el Superclásico?",
			description: "Se resuelve en SÍ si Boca y River convierten 3 goles o más entre los dos en los 90 minutos.",
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "¿Algún equipo chico llega a semifinales de la Copa Argentina?",
			description: "Se resuelve en SÍ si un club fuera de los cinco grandes llega a semifinales.",
			tagSlug:     "copa-argentina",
			tagName:     "Copa Argentina",
			tagColorKey: "emerald",
		},
	}

	for index, seed := range markets {
		tag, err := upsertBootstrapMarketTag(db, seed, index)
		if err != nil {
			return err
		}
		closesAt := bootstrapQuestionClose(time.Now().UTC(), index)
		marketID, err := upsertBootstrapMarket(db, seed, owner, initialProbability, closesAt)
		if err != nil {
			return err
		}
		if err := upsertBootstrapMarketTagAssignment(db, marketID, tag.ID, owner); err != nil {
			return err
		}
	}
	return nil
}

func upsertBootstrapMarketTag(db *gorm.DB, seed bootstrapMarket, index int) (*models.MarketTag, error) {
	tag := models.MarketTag{
		Slug:        seed.tagSlug,
		DisplayName: seed.tagName,
		Description: fmt.Sprintf("Development fixture tag for %s.", seed.title),
		ColorKey:    seed.tagColorKey,
		SortOrder:   index + 1,
		IsActive:    true,
		CreatedBy:   "devbootstrap",
	}

	var existing models.MarketTag
	err := db.Where("slug = ?", tag.Slug).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if err := db.Create(&tag).Error; err != nil {
			return nil, fmt.Errorf("create tag %s: %w", tag.Slug, err)
		}
		fmt.Printf("created tag %s\n", tag.DisplayName)
		return &tag, nil
	}
	if err != nil {
		return nil, fmt.Errorf("load tag %s: %w", tag.Slug, err)
	}

	updates := map[string]any{
		"display_name": tag.DisplayName,
		"description":  tag.Description,
		"color_key":    tag.ColorKey,
		"sort_order":   tag.SortOrder,
		"is_active":    true,
		"created_by":   tag.CreatedBy,
	}
	if err := db.Model(&models.MarketTag{}).Where("id = ?", existing.ID).Updates(updates).Error; err != nil {
		return nil, fmt.Errorf("update tag %s: %w", tag.Slug, err)
	}
	existing.DisplayName = tag.DisplayName
	existing.Description = tag.Description
	existing.ColorKey = tag.ColorKey
	existing.SortOrder = tag.SortOrder
	existing.IsActive = true
	existing.CreatedBy = tag.CreatedBy
	fmt.Printf("updated tag %s\n", tag.DisplayName)
	return &existing, nil
}

// bootstrapMatchClose gives each seeded match its kick-off. A match stops
// trading at kick-off, so this is also when it shows as live. The first one
// (Boca vs River) started at the top of the current hour, so there is always a live match to
// look at; the rest start two weeks out, one every 4 days, at 16:00, 18:30 or
// 21:00 Argentina time (UTC-3).
func bootstrapMatchClose(now time.Time, index int) time.Time {
	if index == 0 {
		// The current hour on the dot (e.g. 14:00), already in the past.
		return now.Add(-time.Minute).Truncate(time.Hour)
	}
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	kickoffs := []time.Duration{
		19 * time.Hour,                // 16:00 ART
		21*time.Hour + 30*time.Minute, // 18:30 ART
		24 * time.Hour,                // 21:00 ART
	}
	return day.AddDate(0, 0, 14+(index-1)*4).Add(kickoffs[index%len(kickoffs)])
}

// bootstrapQuestionClose gives the standalone questions later, staggered dates.
func bootstrapQuestionClose(now time.Time, index int) time.Time {
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	return day.AddDate(0, 0, 20+index*15).Add(22 * time.Hour)
}

func upsertBootstrapMarket(db *gorm.DB, seed bootstrapMarket, owner string, initialProbability float64, closesAt time.Time) (int64, error) {
	now := time.Now().UTC()
	approvedAt := now
	market := models.Market{
		QuestionTitle:      seed.title,
		Description:        seed.description,
		OutcomeType:        "BINARY",
		ResolutionDateTime: closesAt,
		UTCOffset:          0,
		IsResolved:         false,
		ResolutionResult:   "",
		InitialProbability: initialProbability,
		YesLabel:           "YES",
		NoLabel:            "NO",
		LifecycleStatus:    "published",
		ApprovedBy:         "devbootstrap",
		ApprovedAt:         &approvedAt,
		RejectedBy:         "",
		RejectedAt:         nil,
		RejectionReason:    "",
		ProposalCost:       0,
		CreatorUsername:    owner,
		StewardUsername:    owner,
	}

	var existing models.Market
	err := db.Where("question_title = ? AND creator_username = ?", market.QuestionTitle, market.CreatorUsername).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if err := db.Create(&market).Error; err != nil {
			return 0, fmt.Errorf("create market %s: %w", market.QuestionTitle, err)
		}
		fmt.Printf("created %s\n", market.QuestionTitle)
		return market.ID, nil
	}
	if err != nil {
		return 0, fmt.Errorf("load market %s: %w", market.QuestionTitle, err)
	}

	updates := map[string]any{
		"description":                market.Description,
		"outcome_type":               market.OutcomeType,
		"resolution_date_time":       market.ResolutionDateTime,
		"final_resolution_date_time": time.Time{},
		"utc_offset":                 0,
		"is_resolved":                false,
		"resolution_result":          "",
		"initial_probability":        market.InitialProbability,
		"yes_label":                  market.YesLabel,
		"no_label":                   market.NoLabel,
		"lifecycle_status":           market.LifecycleStatus,
		"approved_by":                market.ApprovedBy,
		"approved_at":                market.ApprovedAt,
		"rejected_by":                "",
		"rejected_at":                nil,
		"rejection_reason":           "",
		"proposal_cost":              int64(0),
		"steward_username":           owner,
	}
	if err := db.Model(&models.Market{}).Where("id = ?", existing.ID).Updates(updates).Error; err != nil {
		return 0, fmt.Errorf("update market %s: %w", market.QuestionTitle, err)
	}
	fmt.Printf("updated %s\n", market.QuestionTitle)
	return existing.ID, nil
}

func upsertBootstrapMarketTagAssignment(db *gorm.DB, marketID int64, tagID int64, owner string) error {
	assignment := models.MarketTagAssignment{
		MarketID:   marketID,
		TagID:      tagID,
		AssignedBy: owner,
		Source:     "devbootstrap",
	}

	var existing models.MarketTagAssignment
	err := db.Where("market_id = ? AND tag_id = ?", marketID, tagID).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if err := db.Create(&assignment).Error; err != nil {
			return fmt.Errorf("assign tag %d to market %d: %w", tagID, marketID, err)
		}
		return nil
	}
	if err != nil {
		return fmt.Errorf("load tag assignment %d/%d: %w", marketID, tagID, err)
	}
	if err := db.Model(&models.MarketTagAssignment{}).Where("id = ?", existing.ID).Updates(map[string]any{
		"assigned_by": owner,
		"source":      "devbootstrap",
	}).Error; err != nil {
		return fmt.Errorf("update tag assignment %d/%d: %w", marketID, tagID, err)
	}
	return nil
}

func upsertBootstrapMarketGroups(db *gorm.DB, prefix string, initialProbability float64) error {
	if initialProbability == 0 {
		initialProbability = 0.5
	}
	owner := fmt.Sprintf("%s01", prefix)

	groups := []bootstrapMarketGroup{
		{
			title:       "Boca vs River",
			description: "Superclásico de la Liga Profesional. ¿Quién gana en los 90 minutos?",
			answers:     []string{"Boca", "River", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Racing vs Independiente",
			description: "Clásico de Avellaneda por la Liga Profesional.",
			answers:     []string{"Racing", "Independiente", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Rosario Central vs Newell's",
			description: "Clásico rosarino por la Liga Profesional.",
			answers:     []string{"Rosario Central", "Newell's", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "San Lorenzo vs Huracán",
			description: "Clásico de barrio por la Liga Profesional.",
			answers:     []string{"San Lorenzo", "Huracán", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "¿Quién gana el Clausura 2026?",
			description: "Campeón del Clausura de la Liga Profesional 2026. Instituto y Boca llegan punteros de sus grupos.",
			answers:     []string{"Boca", "Instituto", "Vélez", "River"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Vélez vs Belgrano",
			description: "Octavos de final del Clausura de la Liga Profesional, viernes 20/11 20:00.",
			answers:     []string{"Vélez", "Belgrano", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Defensa y Justicia vs Barracas Central",
			description: "Octavos de final del Clausura de la Liga Profesional, sábado 21/11 15:00.",
			answers:     []string{"Defensa y Justicia", "Barracas Central", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Argentinos Juniors vs Independiente",
			description: "Octavos de final del Clausura de la Liga Profesional, sábado 21/11 17:00.",
			answers:     []string{"Argentinos Juniors", "Independiente", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Rosario Central vs Gimnasia Mendoza",
			description: "Octavos de final del Clausura de la Liga Profesional, domingo 22/11 16:00.",
			answers:     []string{"Rosario Central", "Gimnasia Mendoza", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "River vs Lanús",
			description: "Octavos de final del Clausura de la Liga Profesional, domingo 22/11 19:00.",
			answers:     []string{"River", "Lanús", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Instituto vs Huracán",
			description: "Octavos de final del Clausura de la Liga Profesional, domingo 22/11 22:00.",
			answers:     []string{"Instituto", "Huracán", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Gimnasia La Plata vs Newell's",
			description: "Octavos de final del Clausura de la Liga Profesional, lunes 23/11 17:00.",
			answers:     []string{"Gimnasia La Plata", "Newell's", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Boca vs Independiente Rivadavia",
			description: "Octavos de final del Clausura de la Liga Profesional, miércoles 25/11 21:00.",
			answers:     []string{"Boca", "Independiente Rivadavia", "Draw"},
			tagSlug:     "liga-profesional",
			tagName:     "Liga Profesional",
			tagColorKey: "sky",
		},
		{
			title:       "Talleres vs Belgrano",
			description: "Clásico cordobés por los cuartos de final de la Copa Argentina.",
			answers:     []string{"Talleres", "Belgrano", "Draw"},
			tagSlug:     "copa-argentina",
			tagName:     "Copa Argentina",
			tagColorKey: "emerald",
		},
		{
			title:       "¿Quién avanza: Estudiantes o Lanús?",
			description: "Semifinal de la Copa Argentina, partido único.",
			answers:     []string{"Estudiantes", "Lanús"},
			tagSlug:     "copa-argentina",
			tagName:     "Copa Argentina",
			tagColorKey: "emerald",
		},
		{
			title:       "Vélez vs Platense",
			description: "Final de la Supercopa Argentina.",
			answers:     []string{"Vélez", "Platense", "Draw"},
			tagSlug:     "supercopa",
			tagName:     "Supercopa Argentina",
			tagColorKey: "amber",
		},
	}

	// Determine starting sort order for new tags (after existing ones).
	tagSortOffset := 10

	now := time.Now().UTC()
	for gi, group := range groups {
		closesAt := bootstrapMatchClose(now, gi)

		// Upsert tag (reuse bootstrapMarket adapter).
		tagSeed := bootstrapMarket{
			title:       group.title,
			tagSlug:     group.tagSlug,
			tagName:     group.tagName,
			tagColorKey: group.tagColorKey,
		}
		tag, err := upsertBootstrapMarketTag(db, tagSeed, tagSortOffset+gi)
		if err != nil {
			return err
		}

		// Create child markets and collect their IDs.
		childIDs := make([]int64, 0, len(group.answers))
		for _, answer := range group.answers {
			childTitle := fmt.Sprintf("%s - %s", group.title, answer)
			childSeed := bootstrapMarket{
				title:       childTitle,
				description: group.description,
				tagSlug:     group.tagSlug,
				tagName:     group.tagName,
				tagColorKey: group.tagColorKey,
			}
			marketID, err := upsertBootstrapMarket(db, childSeed, owner, initialProbability, closesAt)
			if err != nil {
				return err
			}
			if err := upsertBootstrapMarketTagAssignment(db, marketID, tag.ID, owner); err != nil {
				return err
			}
			childIDs = append(childIDs, marketID)
		}

		// Upsert the market group.
		groupID, err := upsertBootstrapMarketGroup(db, group, owner, closesAt)
		if err != nil {
			return err
		}

		// Upsert member records.
		for i, answer := range group.answers {
			if err := upsertBootstrapMarketGroupMember(db, groupID, childIDs[i], answer, i); err != nil {
				return err
			}
		}
	}
	return nil
}

func upsertBootstrapMarketGroup(db *gorm.DB, seed bootstrapMarketGroup, owner string, closesAt time.Time) (int64, error) {
	now := time.Now().UTC()
	approvedAt := now
	group := models.MarketGroup{
		QuestionTitle:      seed.title,
		Description:        seed.description,
		GroupType:          "MULTIPLE_CHOICE_BINARY",
		ProbabilityPolicy:  "INDEPENDENT_BINARY",
		ResolutionPolicy:   "INDEPENDENT_CHILDREN",
		LifecycleStatus:    "published",
		CreatorUsername:    owner,
		StewardUsername:    owner,
		ApprovedBy:         "devbootstrap",
		ApprovedAt:         &approvedAt,
		ResolutionDateTime: closesAt,
	}
	// Home, away and draw: the other seeded groups are open questions.
	if len(seed.answers) == 3 {
		group.StartsAt = &closesAt
	}

	var existing models.MarketGroup
	err := db.Where("question_title = ? AND creator_username = ?", group.QuestionTitle, group.CreatorUsername).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if err := db.Create(&group).Error; err != nil {
			return 0, fmt.Errorf("create market group %s: %w", group.QuestionTitle, err)
		}
		fmt.Printf("created market group %s\n", group.QuestionTitle)
		return group.ID, nil
	}
	if err != nil {
		return 0, fmt.Errorf("load market group %s: %w", group.QuestionTitle, err)
	}

	updates := map[string]any{
		"description":          group.Description,
		"group_type":           group.GroupType,
		"probability_policy":   group.ProbabilityPolicy,
		"resolution_policy":    group.ResolutionPolicy,
		"lifecycle_status":     group.LifecycleStatus,
		"steward_username":     group.StewardUsername,
		"approved_by":          group.ApprovedBy,
		"approved_at":          group.ApprovedAt,
		"resolution_date_time": group.ResolutionDateTime,
		"starts_at":            group.StartsAt,
	}
	if err := db.Model(&models.MarketGroup{}).Where("id = ?", existing.ID).Updates(updates).Error; err != nil {
		return 0, fmt.Errorf("update market group %s: %w", group.QuestionTitle, err)
	}
	fmt.Printf("updated market group %s\n", group.QuestionTitle)
	return existing.ID, nil
}

func upsertBootstrapMarketGroupMember(db *gorm.DB, groupID, marketID int64, answerLabel string, displayOrder int) error {
	member := models.MarketGroupMember{
		GroupID:      groupID,
		MarketID:     marketID,
		AnswerLabel:  answerLabel,
		DisplayOrder: displayOrder,
	}

	var existing models.MarketGroupMember
	err := db.Where("group_id = ? AND market_id = ?", groupID, marketID).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if err := db.Create(&member).Error; err != nil {
			return fmt.Errorf("create market group member (group=%d, market=%d): %w", groupID, marketID, err)
		}
		return nil
	}
	if err != nil {
		return fmt.Errorf("load market group member (group=%d, market=%d): %w", groupID, marketID, err)
	}

	updates := map[string]any{
		"answer_label":  answerLabel,
		"display_order": displayOrder,
	}
	if err := db.Model(&models.MarketGroupMember{}).Where("id = ?", existing.ID).Updates(updates).Error; err != nil {
		return fmt.Errorf("update market group member (group=%d, market=%d): %w", groupID, marketID, err)
	}
	return nil
}

func envString(key, fallback string) string {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	return value
}

func envInt(key string, fallback int) (int, error) {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback, nil
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed < 1 || parsed > 100 {
		return 0, fmt.Errorf("%s must be an integer between 1 and 100", key)
	}
	return parsed, nil
}
