package comments

import (
	"errors"
	"testing"
	"time"

	"socialpredict/models"
	"socialpredict/models/modelstesting"

	"gorm.io/gorm"
)

type testClock struct{ now time.Time }

func (c *testClock) Now() time.Time          { return c.now }
func (c *testClock) Advance(d time.Duration) { c.now = c.now.Add(d) }

func newTestService(t *testing.T) (*Service, *gorm.DB, *testClock) {
	t.Helper()
	db := modelstesting.NewFakeDB(t)
	for _, name := range []string{"alice", "bob", "carol", "dave"} {
		user := modelstesting.GenerateUser(name, 0)
		if err := db.Create(&user).Error; err != nil {
			t.Fatalf("create user: %v", err)
		}
	}
	market := modelstesting.GenerateMarket(1, "alice")
	if err := db.Create(&market).Error; err != nil {
		t.Fatalf("create market: %v", err)
	}
	clock := &testClock{now: time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)}
	return NewService(db, clock.Now), db, clock
}

func mustCreate(t *testing.T, svc *Service, clock *testClock, username, body string) *Comment {
	t.Helper()
	c, err := svc.Create(1, Viewer{Username: username}, body)
	if err != nil {
		t.Fatalf("create comment: %v", err)
	}
	clock.Advance(time.Minute)
	return c
}

func TestCreateValidatesBody(t *testing.T) {
	svc, _, _ := newTestService(t)
	long := make([]rune, MaxBodyRunes+1)
	for i := range long {
		long[i] = 'a'
	}

	cases := []struct {
		body string
		want error
	}{
		{"   ", ErrEmptyBody},
		{string(long), ErrBodyTooLong},
		{"mirá https://example.com", ErrLinksNotAllowed},
		{"entrá a www.algo.net", ErrLinksNotAllowed},
		{"seguime en canal.bet", ErrLinksNotAllowed},
		{"sos un PELOTÚDO", ErrBlockedWords},
		{"son unos forros", ErrBlockedWords},
	}
	for _, tc := range cases {
		if _, err := svc.Create(1, Viewer{Username: "bob"}, tc.body); !errors.Is(err, tc.want) {
			t.Errorf("Create(%q) error = %v, want %v", tc.body, err, tc.want)
		}
	}
}

func TestCreateAllowsAdminLinksAndRejectsUnknownMarket(t *testing.T) {
	svc, _, _ := newTestService(t)
	if _, err := svc.Create(1, Viewer{Username: "alice", IsAdmin: true}, "reglas en https://example.com"); err != nil {
		t.Fatalf("admin link comment: %v", err)
	}
	if _, err := svc.Create(99, Viewer{Username: "bob"}, "hola"); !errors.Is(err, ErrMarketNotFound) {
		t.Fatalf("unknown market error = %v", err)
	}
}

func TestCreateRateLimitsAndRejectsDuplicates(t *testing.T) {
	svc, _, clock := newTestService(t)
	if _, err := svc.Create(1, Viewer{Username: "bob"}, "primero"); err != nil {
		t.Fatalf("first comment: %v", err)
	}
	if _, err := svc.Create(1, Viewer{Username: "bob"}, "segundo"); !errors.Is(err, ErrRateLimited) {
		t.Fatalf("second comment error = %v, want rate limit", err)
	}
	clock.Advance(time.Minute)
	if _, err := svc.Create(1, Viewer{Username: "bob"}, "primero"); !errors.Is(err, ErrDuplicate) {
		t.Fatalf("duplicate error = %v", err)
	}

	for i := 0; i < MaxCommentsPerHour; i++ {
		clock.Advance(31 * time.Second)
		_, _ = svc.Create(1, Viewer{Username: "carol"}, "mensaje "+string(rune('a'+i)))
	}
	clock.Advance(31 * time.Second)
	if _, err := svc.Create(1, Viewer{Username: "carol"}, "uno más"); !errors.Is(err, ErrRateLimited) {
		t.Fatalf("hourly limit error = %v", err)
	}
}

func TestMuteBlocksCommentingUntilLifted(t *testing.T) {
	svc, _, clock := newTestService(t)
	if _, err := svc.SetMute("bob", 1, false, "spam", "alice"); err != nil {
		t.Fatalf("mute: %v", err)
	}
	if _, err := svc.Create(1, Viewer{Username: "bob"}, "hola"); !errors.Is(err, ErrMuted) {
		t.Fatalf("muted create error = %v", err)
	}
	clock.Advance(25 * time.Hour)
	if _, err := svc.Create(1, Viewer{Username: "bob"}, "hola"); err != nil {
		t.Fatalf("create after mute expired: %v", err)
	}

	if _, err := svc.SetMute("nobody", 1, false, "", "alice"); !errors.Is(err, ErrUserNotFound) {
		t.Fatalf("unknown user mute error = %v", err)
	}
	if _, err := svc.SetMute("bob", MaxMuteDays+1, false, "", "alice"); !errors.Is(err, ErrInvalidMuteLength) {
		t.Fatalf("long mute error = %v", err)
	}
}

func TestToggleLikeAndListMarksViewer(t *testing.T) {
	svc, _, clock := newTestService(t)
	first := mustCreate(t, svc, clock, "alice", "uno")
	second := mustCreate(t, svc, clock, "bob", "dos")

	liked, likes, err := svc.ToggleLike(first.ID, "bob")
	if err != nil || !liked || likes != 1 {
		t.Fatalf("like = %v %d %v", liked, likes, err)
	}
	liked, likes, err = svc.ToggleLike(first.ID, "bob")
	if err != nil || liked || likes != 0 {
		t.Fatalf("unlike = %v %d %v", liked, likes, err)
	}
	_, _, _ = svc.ToggleLike(first.ID, "carol")

	result, err := svc.List(1, "top", 0, 0, &Viewer{Username: "carol"})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if result.Total != 2 || result.Comments[0].ID != first.ID || !result.Comments[0].LikedByMe {
		t.Fatalf("top list = %+v", result)
	}
	recent, _ := svc.List(1, "recent", 0, 0, nil)
	if recent.Comments[0].ID != second.ID || recent.Comments[0].LikedByMe {
		t.Fatalf("recent list = %+v", recent)
	}
}

func TestReportsAutoHideAndAdminRestore(t *testing.T) {
	svc, db, clock := newTestService(t)
	c := mustCreate(t, svc, clock, "alice", "fija: el partido está arreglado")

	if _, err := svc.Report(c.ID, "alice", "spam"); !errors.Is(err, ErrOwnComment) {
		t.Fatalf("own report error = %v", err)
	}
	if _, err := svc.Report(c.ID, "bob", "nonsense"); !errors.Is(err, ErrInvalidReason) {
		t.Fatalf("invalid reason error = %v", err)
	}
	if hidden, err := svc.Report(c.ID, "bob", "manipulation"); err != nil || hidden {
		t.Fatalf("first report = %v %v", hidden, err)
	}
	if _, err := svc.Report(c.ID, "bob", "spam"); !errors.Is(err, ErrAlreadyReported) {
		t.Fatalf("repeat report error = %v", err)
	}
	_, _ = svc.Report(c.ID, "carol", "manipulation")
	hidden, err := svc.Report(c.ID, "dave", "scam")
	if err != nil || !hidden {
		t.Fatalf("third report = %v %v", hidden, err)
	}

	list, _ := svc.List(1, "", 0, 0, nil)
	if list.Total != 0 {
		t.Fatalf("hidden comment still listed")
	}
	queue, err := svc.ModerationQueue("hidden", 0, 0)
	if err != nil || len(queue) != 1 || len(queue[0].Reports) != 3 || queue[0].MarketTitle == "" {
		t.Fatalf("queue = %+v %v", queue, err)
	}

	if err := svc.Moderate(c.ID, "restore", "admin"); err != nil {
		t.Fatalf("restore: %v", err)
	}
	var reports int64
	db.Model(&models.MarketCommentReport{}).Where("comment_id = ?", c.ID).Count(&reports)
	list, _ = svc.List(1, "", 0, 0, nil)
	if list.Total != 1 || reports != 0 {
		t.Fatalf("after restore total=%d reports=%d", list.Total, reports)
	}
	if err := svc.Moderate(c.ID, "bogus", "admin"); !errors.Is(err, ErrInvalidAction) {
		t.Fatalf("bogus action error = %v", err)
	}
}

func TestDeleteOnlyByAuthorOrAdmin(t *testing.T) {
	svc, _, clock := newTestService(t)
	c := mustCreate(t, svc, clock, "alice", "hola")

	if err := svc.Delete(c.ID, Viewer{Username: "bob"}); !errors.Is(err, ErrForbidden) {
		t.Fatalf("other user delete error = %v", err)
	}
	if err := svc.Delete(c.ID, Viewer{Username: "alice"}); err != nil {
		t.Fatalf("author delete: %v", err)
	}
	if err := svc.Delete(c.ID, Viewer{Username: "alice"}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("second delete error = %v", err)
	}

	other := mustCreate(t, svc, clock, "bob", "chau")
	if err := svc.Delete(other.ID, Viewer{Username: "carol", IsAdmin: true}); err != nil {
		t.Fatalf("admin delete: %v", err)
	}
}
