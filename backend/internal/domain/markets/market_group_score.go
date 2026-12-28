package markets

import (
	"context"
	"strings"
	"time"

	users "socialpredict/internal/domain/users"
)

const (
	// MaxMatchGoals bounds the score one team can be given.
	MaxMatchGoals = 99
	// matchAnswerCount is home, away and draw.
	matchAnswerCount = 3
)

// MarketGroupScoreRepository persists the score of a match. The score is
// display data: it never moves prices, positions or payouts.
type MarketGroupScoreRepository interface {
	UpdateMarketGroupScore(ctx context.Context, groupID int64, homeScore int, awayScore int, updatedAt time.Time) (*MarketGroup, error)
}

// UpdateMarketGroupScore sets the score of a match that already started. Only
// an admin or the group steward can do it.
func (s *Service) UpdateMarketGroupScore(ctx context.Context, groupID int64, actorUsername string, homeScore int, awayScore int) (*MarketGroup, error) {
	actorUsername = strings.TrimSpace(actorUsername)
	if groupID <= 0 || actorUsername == "" || !validMatchGoals(homeScore) || !validMatchGoals(awayScore) {
		return nil, ErrInvalidInput
	}
	groupRepo, err := s.marketGroupRepository()
	if err != nil {
		return nil, err
	}
	scoreRepo, ok := s.repo.(MarketGroupScoreRepository)
	if !ok {
		return nil, ErrInvalidState
	}
	group, err := groupRepo.GetMarketGroup(ctx, groupID)
	if err != nil {
		return nil, err
	}
	if group == nil {
		return nil, ErrMarketGroupNotFound
	}
	if err := s.ensureCanScoreMarketGroup(ctx, group, actorUsername); err != nil {
		return nil, err
	}

	now := s.clock.Now()
	if group.StartsAt == nil || group.StartsAt.After(now) {
		return nil, ErrInvalidState
	}
	// A resolved match stays editable so the final score can be corrected.
	switch NormalizeLifecycleStatus(group.LifecycleStatus) {
	case MarketLifecyclePublished, MarketLifecycleClosed, MarketLifecycleResolved:
	default:
		return nil, ErrInvalidState
	}
	return scoreRepo.UpdateMarketGroupScore(ctx, groupID, homeScore, awayScore, now)
}

func (s *Service) ensureCanScoreMarketGroup(ctx context.Context, group *MarketGroup, actorUsername string) error {
	if s.userService == nil {
		return ErrUnauthorized
	}
	user, err := s.userService.GetPublicUser(ctx, actorUsername)
	if err != nil || user == nil {
		return ErrUserNotFound
	}
	if users.NormalizeUserType(user.UserType) == users.UserTypeAdmin {
		return nil
	}
	if users.NormalizeModeratorStatus(user.UserType, string(user.ModeratorStatus)) == users.ModeratorStatusSuspended {
		return ErrUnauthorized
	}
	if !group.StewardedBy(actorUsername) {
		return ErrUnauthorized
	}
	return nil
}

func validMatchGoals(goals int) bool {
	return goals >= 0 && goals <= MaxMatchGoals
}
