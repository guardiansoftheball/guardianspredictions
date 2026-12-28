package markets_test

import (
	"context"
	"errors"
	"testing"
	"time"

	markets "socialpredict/internal/domain/markets"
	dusers "socialpredict/internal/domain/users"
	"socialpredict/models"
)

func matchScoreUserService() noopUserService {
	return newNoopUserService(func(service *noopUserService) {
		service.getPublicUserFunc = func(_ context.Context, username string) (*dusers.PublicUser, error) {
			if username == "admin" {
				return &dusers.PublicUser{Username: username, UserType: string(dusers.UserTypeAdmin)}, nil
			}
			return activeModeratorUser(username), nil
		}
	})
}

func TestUpdateMarketGroupScorePermissionsAndRules(t *testing.T) {
	now := marketsTestTime()
	db, repo, group, _ := seedAnswerAdditionGroup(t, now)
	service := markets.NewService(repo, matchScoreUserService(), newFixedClock(now), markets.Config{})
	ctx := context.Background()
	setStart := func(startsAt *time.Time) {
		t.Helper()
		if err := db.Model(&models.MarketGroup{}).Where("id = ?", group.ID).Update("starts_at", startsAt).Error; err != nil {
			t.Fatalf("set starts_at: %v", err)
		}
	}
	expect := func(username string, home, away int, want error) {
		t.Helper()
		if _, err := service.UpdateMarketGroupScore(ctx, group.ID, username, home, away); !errors.Is(err, want) {
			t.Fatalf("UpdateMarketGroupScore(%s, %d, %d) error = %v, want %v", username, home, away, err, want)
		}
	}

	expect("steward", 1, 0, markets.ErrInvalidState) // not a match
	future := now.Add(time.Hour)
	setStart(&future)
	expect("steward", 1, 0, markets.ErrInvalidState) // not started
	started := now.Add(-time.Hour)
	setStart(&started)
	expect("othermod", 1, 0, markets.ErrUnauthorized)
	expect("steward", -1, 0, markets.ErrInvalidInput)
	expect("steward", 0, markets.MaxMatchGoals+1, markets.ErrInvalidInput)

	updated, err := service.UpdateMarketGroupScore(ctx, group.ID, "steward", 2, 0)
	if err != nil {
		t.Fatalf("steward update: %v", err)
	}
	if updated.HomeScore == nil || updated.AwayScore == nil || *updated.HomeScore != 2 || *updated.AwayScore != 0 {
		t.Fatalf("unexpected score %v - %v", updated.HomeScore, updated.AwayScore)
	}
	expect("admin", 2, 1, nil)

	if err := repo.MarkMarketGroupResolved(ctx, group.ID, now); err != nil {
		t.Fatalf("resolve group: %v", err)
	}
	expect("admin", 3, 1, nil) // the final score can be corrected
}

func TestProposeMarketGroupAnswerAdditionRejectsMatches(t *testing.T) {
	now := marketsTestTime()
	db, repo, group, _ := seedAnswerAdditionGroup(t, now)
	if err := db.Model(&models.MarketGroup{}).Where("id = ?", group.ID).Update("starts_at", now.Add(time.Hour)).Error; err != nil {
		t.Fatalf("set starts_at: %v", err)
	}
	service := markets.NewService(repo, matchScoreUserService(), newFixedClock(now), markets.Config{})
	_, err := service.ProposeMarketGroupAnswerAddition(context.Background(), group.ID, "proposer", markets.MarketGroupAnswerAdditionRequest{AnswerLabel: "Other"})
	if !errors.Is(err, markets.ErrInvalidState) {
		t.Fatalf("error = %v, want ErrInvalidState", err)
	}
}

func TestCreateMarketGroupMatchClosesAtKickoff(t *testing.T) {
	now := marketsTestTime()
	kickoff := now.Add(72 * time.Hour)
	var created *markets.MarketGroup
	repo := newProjectionRepo(func(repo *projectionRepo) {
		nextID := int64(0)
		repo.createFunc = func(_ context.Context, market *markets.Market) error {
			nextID++
			market.ID = nextID
			if !market.ResolutionDateTime.Equal(kickoff) {
				t.Fatalf("child closes at %s, want %s", market.ResolutionDateTime, kickoff)
			}
			return nil
		}
		repo.createMarketGroupFunc = func(_ context.Context, group *markets.MarketGroup, _ []markets.MarketGroupMember) error {
			created = group
			return nil
		}
	})
	usersSvc := newNoopUserService(func(service *noopUserService) {
		service.getPublicUserFunc = func(_ context.Context, username string) (*dusers.PublicUser, error) {
			return activeModeratorUser(username), nil
		}
		service.validateUserBalanceFunc = func(context.Context, string, int64, int64) error { return nil }
		service.deductBalanceFunc = func(context.Context, string, int64) error { return nil }
	})
	service := markets.NewService(repo, usersSvc, newFixedClock(now), markets.Config{})

	req := markets.MarketGroupCreateRequest{
		QuestionTitle:              "Boca vs River",
		ResolutionDateTime:         now.Add(500 * time.Hour),
		AnswerLabels:               []string{"Boca", "River", "Draw"},
		AutoApproveAnswerAdditions: true,
		StartsAt:                   &kickoff,
	}
	if _, err := service.CreateMarketGroup(context.Background(), req, "moderator"); err != nil {
		t.Fatalf("CreateMarketGroup: %v", err)
	}
	if created == nil || created.StartsAt == nil || !created.StartsAt.Equal(kickoff) || !created.ResolutionDateTime.Equal(kickoff) {
		t.Fatalf("unexpected match group: %+v", created)
	}
	if created.AutoApproveAnswerAdditions {
		t.Fatalf("a match must not auto-approve new answers")
	}

	req.AnswerLabels = []string{"Boca", "River"}
	if _, err := service.CreateMarketGroup(context.Background(), req, "moderator"); !errors.Is(err, markets.ErrInvalidInput) {
		t.Fatalf("two answers error = %v, want ErrInvalidInput", err)
	}
}
