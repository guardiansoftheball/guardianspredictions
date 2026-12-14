package comments

import (
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"socialpredict/models"

	"golang.org/x/text/unicode/norm"
	"gorm.io/gorm"
)

const (
	MaxBodyRunes         = 500
	MaxReportReasonRunes = 200
	AutoHideReportCount  = 3
	MinCommentInterval   = 30 * time.Second
	MaxCommentsPerHour   = 20
	DuplicateWindow      = 24 * time.Hour
	MaxMuteDays          = 365
	DefaultListLimit     = 50
	MaxListLimit         = 100
)

var (
	ErrNotFound          = errors.New("comment not found")
	ErrMarketNotFound    = errors.New("market not found")
	ErrUserNotFound      = errors.New("user not found")
	ErrEmptyBody         = errors.New("comment body is required")
	ErrBodyTooLong       = errors.New("comment body exceeds maximum length")
	ErrLinksNotAllowed   = errors.New("links are not allowed in comments")
	ErrBlockedWords      = errors.New("comment contains blocked words")
	ErrDuplicate         = errors.New("duplicate comment")
	ErrRateLimited       = errors.New("commenting too fast")
	ErrMuted             = errors.New("user is muted from commenting")
	ErrForbidden         = errors.New("not allowed to modify this comment")
	ErrOwnComment        = errors.New("cannot report your own comment")
	ErrAlreadyReported   = errors.New("comment already reported")
	ErrInvalidReason     = errors.New("invalid report reason")
	ErrInvalidAction     = errors.New("invalid moderation action")
	ErrInvalidMuteLength = errors.New("invalid mute length")
)

// ReportReasons are the report categories users can pick from. They mirror the
// community rules page in the frontend.
var ReportReasons = map[string]struct{}{
	"spam":         {},
	"harassment":   {},
	"hate":         {},
	"manipulation": {},
	"scam":         {},
	"personal":     {},
	"other":        {},
}

var linkPattern = regexp.MustCompile(`(?i)(https?://|www\.|\bt\.me/|\b[a-z0-9-]+\.(com|net|org|ar|io|gg|me|ly|xyz|info|co|app|bet|link|site|online|tk)\b)`)

// blockedWords are matched against whole normalized words, plus a plural "s".
var blockedWords = map[string]struct{}{
	"puto": {}, "puta": {}, "pelotudo": {}, "pelotuda": {}, "conchudo": {}, "conchuda": {},
	"forro": {}, "forra": {}, "pajero": {}, "pajera": {}, "mogolico": {}, "mogolica": {},
	"trolo": {}, "sorete": {}, "hdp": {}, "retrasado": {}, "retrasada": {},
	"fuck": {}, "fucking": {}, "cunt": {}, "faggot": {}, "nigger": {}, "nigga": {}, "retard": {}, "bitch": {},
}

type Viewer struct {
	Username string
	IsAdmin  bool
}

type Comment struct {
	ID           int64
	MarketID     int64
	Username     string
	Body         string
	LikeCount    int64
	LikedByMe    bool
	ReportedByMe bool
	CreatedAt    time.Time
}

type ListResult struct {
	Comments []Comment
	Total    int64
}

type ModerationReport struct {
	Username  string
	Reason    string
	CreatedAt time.Time
}

type ModerationItem struct {
	models.MarketComment
	MarketTitle string
	AuthorMuted bool
	Reports     []ModerationReport
}

type Service struct {
	db  *gorm.DB
	now func() time.Time
}

func NewService(db *gorm.DB, now func() time.Time) *Service {
	if now == nil {
		now = time.Now
	}
	return &Service{db: db, now: now}
}

func (s *Service) List(marketID int64, sort string, limit, offset int, viewer *Viewer) (*ListResult, error) {
	if limit <= 0 || limit > MaxListLimit {
		limit = DefaultListLimit
	}
	if offset < 0 {
		offset = 0
	}

	base := s.db.Model(&models.MarketComment{}).Where("market_id = ? AND status = ?", marketID, models.CommentStatusVisible)
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, err
	}

	order := "created_at DESC, id DESC"
	if sort == "top" {
		order = "like_count DESC, created_at DESC, id DESC"
	}
	var rows []models.MarketComment
	if err := base.Order(order).Limit(limit).Offset(offset).Find(&rows).Error; err != nil {
		return nil, err
	}

	liked := map[int64]bool{}
	reported := map[int64]bool{}
	if viewer != nil && len(rows) > 0 {
		ids := make([]int64, len(rows))
		for i, row := range rows {
			ids[i] = row.ID
		}
		var likedIDs, reportedIDs []int64
		if err := s.db.Model(&models.MarketCommentLike{}).Where("username = ? AND comment_id IN ?", viewer.Username, ids).Pluck("comment_id", &likedIDs).Error; err != nil {
			return nil, err
		}
		if err := s.db.Model(&models.MarketCommentReport{}).Where("username = ? AND comment_id IN ?", viewer.Username, ids).Pluck("comment_id", &reportedIDs).Error; err != nil {
			return nil, err
		}
		for _, id := range likedIDs {
			liked[id] = true
		}
		for _, id := range reportedIDs {
			reported[id] = true
		}
	}

	out := make([]Comment, len(rows))
	for i, row := range rows {
		out[i] = toComment(row, liked[row.ID], reported[row.ID])
	}
	return &ListResult{Comments: out, Total: total}, nil
}

func (s *Service) Create(marketID int64, author Viewer, rawBody string) (*Comment, error) {
	body := strings.TrimSpace(rawBody)
	if body == "" {
		return nil, ErrEmptyBody
	}
	if utf8.RuneCountInString(body) > MaxBodyRunes {
		return nil, ErrBodyTooLong
	}
	if !author.IsAdmin && linkPattern.MatchString(body) {
		return nil, ErrLinksNotAllowed
	}
	if containsBlockedWord(body) {
		return nil, ErrBlockedWords
	}

	var marketCount int64
	if err := s.db.Model(&models.Market{}).Where("id = ?", marketID).Count(&marketCount).Error; err != nil {
		return nil, err
	}
	if marketCount == 0 {
		return nil, ErrMarketNotFound
	}

	now := s.now()
	muted, err := s.isMuted(author.Username, now)
	if err != nil {
		return nil, err
	}
	if muted {
		return nil, ErrMuted
	}

	if !author.IsAdmin {
		if err := s.checkRateLimit(author.Username, now); err != nil {
			return nil, err
		}
	}

	var dupes int64
	if err := s.db.Model(&models.MarketComment{}).
		Where("username = ? AND market_id = ? AND body = ? AND created_at > ? AND status <> ?", author.Username, marketID, body, now.Add(-DuplicateWindow), models.CommentStatusDeleted).
		Count(&dupes).Error; err != nil {
		return nil, err
	}
	if dupes > 0 {
		return nil, ErrDuplicate
	}

	row := models.MarketComment{
		MarketID:  marketID,
		Username:  author.Username,
		Body:      body,
		Status:    models.CommentStatusVisible,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := s.db.Create(&row).Error; err != nil {
		return nil, err
	}
	comment := toComment(row, false, false)
	return &comment, nil
}

// Delete removes a comment for its author or an admin. The row is kept with a
// deleted status.
func (s *Service) Delete(commentID int64, viewer Viewer) error {
	row, err := s.find(commentID)
	if err != nil {
		return err
	}
	if row.Status == models.CommentStatusDeleted {
		return ErrNotFound
	}
	if row.Username != viewer.Username && !viewer.IsAdmin {
		return ErrForbidden
	}
	now := s.now()
	updates := map[string]any{"status": models.CommentStatusDeleted, "updated_at": now}
	if row.Username != viewer.Username {
		updates["moderated_by"] = viewer.Username
		updates["moderated_at"] = now
	}
	return s.db.Model(&models.MarketComment{}).Where("id = ?", commentID).Updates(updates).Error
}

// ToggleLike likes or unlikes a visible comment and returns the new state.
func (s *Service) ToggleLike(commentID int64, username string) (liked bool, likes int64, err error) {
	err = s.db.Transaction(func(tx *gorm.DB) error {
		var row models.MarketComment
		if err := tx.Where("id = ? AND status = ?", commentID, models.CommentStatusVisible).First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}

		res := tx.Where("comment_id = ? AND username = ?", commentID, username).Delete(&models.MarketCommentLike{})
		if res.Error != nil {
			return res.Error
		}
		delta := -1
		liked = false
		if res.RowsAffected == 0 {
			if err := tx.Create(&models.MarketCommentLike{CommentID: commentID, Username: username, CreatedAt: s.now()}).Error; err != nil {
				return err
			}
			delta = 1
			liked = true
		}
		if err := tx.Model(&models.MarketComment{}).Where("id = ?", commentID).
			Update("like_count", gorm.Expr("like_count + ?", delta)).Error; err != nil {
			return err
		}
		return tx.Model(&models.MarketComment{}).Where("id = ?", commentID).Pluck("like_count", &likes).Error
	})
	return liked, likes, err
}

// Report flags a comment. Once it collects AutoHideReportCount reports it is
// hidden until an admin reviews it.
func (s *Service) Report(commentID int64, username, reason string) (hidden bool, err error) {
	reason = strings.TrimSpace(strings.ToLower(reason))
	if _, ok := ReportReasons[reason]; !ok {
		return false, ErrInvalidReason
	}

	err = s.db.Transaction(func(tx *gorm.DB) error {
		var row models.MarketComment
		if err := tx.Where("id = ? AND status = ?", commentID, models.CommentStatusVisible).First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if row.Username == username {
			return ErrOwnComment
		}

		var existing int64
		if err := tx.Model(&models.MarketCommentReport{}).Where("comment_id = ? AND username = ?", commentID, username).Count(&existing).Error; err != nil {
			return err
		}
		if existing > 0 {
			return ErrAlreadyReported
		}

		now := s.now()
		if err := tx.Create(&models.MarketCommentReport{CommentID: commentID, Username: username, Reason: reason, CreatedAt: now}).Error; err != nil {
			return err
		}
		updates := map[string]any{"report_count": gorm.Expr("report_count + 1")}
		if row.ReportCount+1 >= AutoHideReportCount {
			updates["status"] = models.CommentStatusHidden
			updates["moderated_by"] = "auto"
			updates["moderated_at"] = now
			hidden = true
		}
		return tx.Model(&models.MarketComment{}).Where("id = ?", commentID).Updates(updates).Error
	})
	return hidden, err
}

// ModerationQueue lists comments that need attention: hidden ones, or visible
// ones with at least one report.
func (s *Service) ModerationQueue(status string, limit, offset int) ([]ModerationItem, error) {
	if limit <= 0 || limit > MaxListLimit {
		limit = DefaultListLimit
	}
	if offset < 0 {
		offset = 0
	}

	query := s.db.Model(&models.MarketComment{})
	switch status {
	case "hidden":
		query = query.Where("status = ?", models.CommentStatusHidden)
	case "reported":
		query = query.Where("status = ? AND report_count > 0", models.CommentStatusVisible)
	default:
		query = query.Where("status = ? OR (status = ? AND report_count > 0)", models.CommentStatusHidden, models.CommentStatusVisible)
	}

	var rows []models.MarketComment
	if err := query.Order("report_count DESC, created_at DESC").Limit(limit).Offset(offset).Find(&rows).Error; err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return []ModerationItem{}, nil
	}

	ids := make([]int64, len(rows))
	marketIDs := make([]int64, 0, len(rows))
	authors := make([]string, 0, len(rows))
	for i, row := range rows {
		ids[i] = row.ID
		marketIDs = append(marketIDs, row.MarketID)
		authors = append(authors, row.Username)
	}

	var reports []models.MarketCommentReport
	if err := s.db.Where("comment_id IN ?", ids).Order("created_at ASC").Find(&reports).Error; err != nil {
		return nil, err
	}
	reportsByComment := map[int64][]ModerationReport{}
	for _, report := range reports {
		reportsByComment[report.CommentID] = append(reportsByComment[report.CommentID], ModerationReport{
			Username:  report.Username,
			Reason:    report.Reason,
			CreatedAt: report.CreatedAt,
		})
	}

	var markets []struct {
		ID            int64
		QuestionTitle string
	}
	if err := s.db.Model(&models.Market{}).Select("id, question_title").Where("id IN ?", marketIDs).Find(&markets).Error; err != nil {
		return nil, err
	}
	titles := map[int64]string{}
	for _, market := range markets {
		titles[market.ID] = market.QuestionTitle
	}

	var mutedNames []string
	if err := s.db.Model(&models.CommentMute{}).Where("username IN ? AND muted_until > ?", authors, s.now()).Pluck("username", &mutedNames).Error; err != nil {
		return nil, err
	}
	muted := map[string]bool{}
	for _, name := range mutedNames {
		muted[name] = true
	}

	items := make([]ModerationItem, len(rows))
	for i, row := range rows {
		items[i] = ModerationItem{
			MarketComment: row,
			MarketTitle:   titles[row.MarketID],
			AuthorMuted:   muted[row.Username],
			Reports:       reportsByComment[row.ID],
		}
	}
	return items, nil
}

// Moderate applies an admin decision: "restore" shows the comment and clears
// its reports, "hide" hides it, and "delete" removes it.
func (s *Service) Moderate(commentID int64, action, admin string) error {
	row, err := s.find(commentID)
	if err != nil {
		return err
	}
	if row.Status == models.CommentStatusDeleted {
		return ErrNotFound
	}

	now := s.now()
	updates := map[string]any{"moderated_by": admin, "moderated_at": now, "updated_at": now}
	switch action {
	case "restore":
		updates["status"] = models.CommentStatusVisible
		updates["report_count"] = 0
	case "hide":
		updates["status"] = models.CommentStatusHidden
	case "delete":
		updates["status"] = models.CommentStatusDeleted
	default:
		return ErrInvalidAction
	}

	return s.db.Transaction(func(tx *gorm.DB) error {
		if action == "restore" {
			if err := tx.Where("comment_id = ?", commentID).Delete(&models.MarketCommentReport{}).Error; err != nil {
				return err
			}
		}
		return tx.Model(&models.MarketComment{}).Where("id = ?", commentID).Updates(updates).Error
	})
}

// SetMute mutes a user for the given number of days; zero days lifts the mute.
// PermanentMuteUntil marks a mute with no end date.
var PermanentMuteUntil = time.Date(9999, 12, 31, 0, 0, 0, 0, time.UTC)

// IsPermanentMute reports whether a mute's end date is the permanent marker.
func IsPermanentMute(until time.Time) bool {
	return !until.Before(PermanentMuteUntil)
}

// SetMute mutes username for days days, or with no end date when permanent
// is set (days is then ignored). days == 0 without permanent lifts the mute.
func (s *Service) SetMute(username string, days int, permanent bool, reason, admin string) (*models.CommentMute, error) {
	if !permanent && (days < 0 || days > MaxMuteDays) {
		return nil, ErrInvalidMuteLength
	}
	var userCount int64
	if err := s.db.Model(&models.User{}).Where("username = ?", username).Count(&userCount).Error; err != nil {
		return nil, err
	}
	if userCount == 0 {
		return nil, ErrUserNotFound
	}

	if days == 0 && !permanent {
		if err := s.db.Where("username = ?", username).Delete(&models.CommentMute{}).Error; err != nil {
			return nil, err
		}
		return nil, nil
	}

	now := s.now()
	until := now.Add(time.Duration(days) * 24 * time.Hour)
	if permanent {
		until = PermanentMuteUntil
	}
	mute := models.CommentMute{
		Username:   username,
		MutedUntil: until,
		Reason:     strings.TrimSpace(reason),
		MutedBy:    admin,
		CreatedAt:  now,
		UpdatedAt:  now,
	}
	if err := s.db.Save(&mute).Error; err != nil {
		return nil, err
	}
	return &mute, nil
}

// ListMutes returns the mutes still in force, newest first.
func (s *Service) ListMutes() ([]models.CommentMute, error) {
	var rows []models.CommentMute
	err := s.db.Where("muted_until > ?", s.now()).
		Order("created_at DESC").
		Limit(500).
		Find(&rows).Error
	return rows, err
}

func (s *Service) find(commentID int64) (*models.MarketComment, error) {
	var row models.MarketComment
	if err := s.db.Where("id = ?", commentID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &row, nil
}

func (s *Service) isMuted(username string, now time.Time) (bool, error) {
	var count int64
	err := s.db.Model(&models.CommentMute{}).Where("username = ? AND muted_until > ?", username, now).Count(&count).Error
	return count > 0, err
}

func (s *Service) checkRateLimit(username string, now time.Time) error {
	var recent int64
	if err := s.db.Model(&models.MarketComment{}).Where("username = ? AND created_at > ?", username, now.Add(-MinCommentInterval)).Count(&recent).Error; err != nil {
		return err
	}
	if recent > 0 {
		return ErrRateLimited
	}
	var lastHour int64
	if err := s.db.Model(&models.MarketComment{}).Where("username = ? AND created_at > ?", username, now.Add(-time.Hour)).Count(&lastHour).Error; err != nil {
		return err
	}
	if lastHour >= MaxCommentsPerHour {
		return ErrRateLimited
	}
	return nil
}

func toComment(row models.MarketComment, liked, reported bool) Comment {
	return Comment{
		ID:           row.ID,
		MarketID:     row.MarketID,
		Username:     row.Username,
		Body:         row.Body,
		LikeCount:    row.LikeCount,
		LikedByMe:    liked,
		ReportedByMe: reported,
		CreatedAt:    row.CreatedAt,
	}
}

func containsBlockedWord(body string) bool {
	words := strings.FieldsFunc(normalizeText(body), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	})
	for _, word := range words {
		if _, ok := blockedWords[word]; ok {
			return true
		}
		if strings.HasSuffix(word, "s") {
			if _, ok := blockedWords[strings.TrimSuffix(word, "s")]; ok {
				return true
			}
		}
	}
	return false
}

// normalizeText lowercases and strips accents so "Pelotúdo" matches "pelotudo".
func normalizeText(text string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(strings.ToLower(text)) {
		if unicode.Is(unicode.Mn, r) {
			continue
		}
		b.WriteRune(r)
	}
	return b.String()
}
