package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"socialpredict/handlers"
	"socialpredict/handlers/authhttp"
	"socialpredict/handlers/comments"
	dusers "socialpredict/internal/domain/users"
	authsvc "socialpredict/internal/service/auth"

	"github.com/gorilla/mux"
)

type Handler struct {
	svc  *comments.Service
	auth authsvc.Authenticator
}

func NewHandler(svc *comments.Service, auth authsvc.Authenticator) *Handler {
	return &Handler{svc: svc, auth: auth}
}

type commentResponse struct {
	ID           int64     `json:"id"`
	MarketID     int64     `json:"marketId"`
	Username     string    `json:"username"`
	Body         string    `json:"body"`
	Likes        int64     `json:"likes"`
	LikedByMe    bool      `json:"likedByMe"`
	ReportedByMe bool      `json:"reportedByMe"`
	CreatedAt    time.Time `json:"createdAt"`
}

type listResponse struct {
	Comments []commentResponse `json:"comments"`
	Total    int64             `json:"total"`
}

type likeResponse struct {
	Liked bool  `json:"liked"`
	Likes int64 `json:"likes"`
}

type reportResponse struct {
	Hidden bool `json:"hidden"`
}

type moderationReportResponse struct {
	Username  string    `json:"username"`
	Reason    string    `json:"reason"`
	CreatedAt time.Time `json:"createdAt"`
}

type moderationItemResponse struct {
	ID          int64                      `json:"id"`
	MarketID    int64                      `json:"marketId"`
	MarketTitle string                     `json:"marketTitle"`
	Username    string                     `json:"username"`
	Body        string                     `json:"body"`
	Status      string                     `json:"status"`
	Likes       int64                      `json:"likes"`
	ReportCount int64                      `json:"reportCount"`
	ModeratedBy string                     `json:"moderatedBy,omitempty"`
	AuthorMuted bool                       `json:"authorMuted"`
	Reports     []moderationReportResponse `json:"reports"`
	CreatedAt   time.Time                  `json:"createdAt"`
}

type muteResponse struct {
	Username   string     `json:"username"`
	Muted      bool       `json:"muted"`
	Permanent  bool       `json:"permanent"`
	MutedUntil *time.Time `json:"mutedUntil,omitempty"`
}

type mutedUserResponse struct {
	Username   string     `json:"username"`
	Permanent  bool       `json:"permanent"`
	MutedUntil *time.Time `json:"mutedUntil,omitempty"`
	Reason     string     `json:"reason"`
	MutedBy    string     `json:"mutedBy"`
	MutedAt    time.Time  `json:"mutedAt"`
}

type createRequest struct {
	Body string `json:"body"`
}

type reportRequest struct {
	Reason string `json:"reason"`
}

type moderateRequest struct {
	Action string `json:"action"`
}

type muteRequest struct {
	Days      int    `json:"days"`
	Permanent bool   `json:"permanent"`
	Reason    string `json:"reason"`
}

// ListMarketComments returns the visible comments of a market. Login is
// optional; when present the response marks the viewer's likes and reports.
func (h *Handler) ListMarketComments(w http.ResponseWriter, r *http.Request) {
	marketID, ok := pathInt64(w, r, "id")
	if !ok {
		return
	}
	var viewer *comments.Viewer
	if h.auth != nil {
		if user, authErr := h.auth.CurrentUser(r); authErr == nil {
			v := viewerFromUser(user)
			viewer = &v
		}
	}

	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	offset, _ := strconv.Atoi(q.Get("offset"))
	result, err := h.svc.List(marketID, q.Get("sort"), limit, offset, viewer)
	if err != nil {
		writeServiceFailure(w, err)
		return
	}

	out := listResponse{Comments: make([]commentResponse, len(result.Comments)), Total: result.Total}
	for i, c := range result.Comments {
		out.Comments[i] = toCommentResponse(c)
	}
	_ = handlers.WriteResult(w, http.StatusOK, out)
}

func (h *Handler) CreateMarketComment(w http.ResponseWriter, r *http.Request) {
	marketID, ok := pathInt64(w, r, "id")
	if !ok {
		return
	}
	user, ok := h.requireUser(w, r)
	if !ok {
		return
	}
	var in createRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&in); err != nil {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return
	}

	created, err := h.svc.Create(marketID, viewerFromUser(user), in.Body)
	if err != nil {
		writeServiceFailure(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusCreated, toCommentResponse(*created))
}

func (h *Handler) DeleteComment(w http.ResponseWriter, r *http.Request) {
	commentID, ok := pathInt64(w, r, "id")
	if !ok {
		return
	}
	user, ok := h.requireUser(w, r)
	if !ok {
		return
	}
	if err := h.svc.Delete(commentID, viewerFromUser(user)); err != nil {
		writeServiceFailure(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, map[string]bool{"deleted": true})
}

func (h *Handler) ToggleCommentLike(w http.ResponseWriter, r *http.Request) {
	commentID, ok := pathInt64(w, r, "id")
	if !ok {
		return
	}
	user, ok := h.requireUser(w, r)
	if !ok {
		return
	}
	liked, likes, err := h.svc.ToggleLike(commentID, user.Username)
	if err != nil {
		writeServiceFailure(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, likeResponse{Liked: liked, Likes: likes})
}

func (h *Handler) ReportComment(w http.ResponseWriter, r *http.Request) {
	commentID, ok := pathInt64(w, r, "id")
	if !ok {
		return
	}
	user, ok := h.requireUser(w, r)
	if !ok {
		return
	}
	var in reportRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&in); err != nil {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return
	}
	hidden, err := h.svc.Report(commentID, user.Username, in.Reason)
	if err != nil {
		writeServiceFailure(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, reportResponse{Hidden: hidden})
}

func (h *Handler) AdminListComments(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireCommentModerator(w, r); !ok {
		return
	}
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	offset, _ := strconv.Atoi(q.Get("offset"))
	items, err := h.svc.ModerationQueue(q.Get("status"), limit, offset)
	if err != nil {
		writeServiceFailure(w, err)
		return
	}

	out := make([]moderationItemResponse, len(items))
	for i, item := range items {
		reports := make([]moderationReportResponse, len(item.Reports))
		for j, report := range item.Reports {
			reports[j] = moderationReportResponse{Username: report.Username, Reason: report.Reason, CreatedAt: report.CreatedAt}
		}
		out[i] = moderationItemResponse{
			ID:          item.ID,
			MarketID:    item.MarketID,
			MarketTitle: item.MarketTitle,
			Username:    item.Username,
			Body:        item.Body,
			Status:      item.Status,
			Likes:       item.LikeCount,
			ReportCount: item.ReportCount,
			ModeratedBy: item.ModeratedBy,
			AuthorMuted: item.AuthorMuted,
			Reports:     reports,
			CreatedAt:   item.CreatedAt,
		}
	}
	_ = handlers.WriteResult(w, http.StatusOK, out)
}

func (h *Handler) AdminModerateComment(w http.ResponseWriter, r *http.Request) {
	commentID, ok := pathInt64(w, r, "id")
	if !ok {
		return
	}
	admin, ok := h.requireCommentModerator(w, r)
	if !ok {
		return
	}
	var in moderateRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&in); err != nil {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return
	}
	if err := h.svc.Moderate(commentID, in.Action, admin.Username); err != nil {
		writeServiceFailure(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, map[string]string{"action": in.Action})
}

func (h *Handler) AdminSetCommentMute(w http.ResponseWriter, r *http.Request) {
	admin, ok := h.requireCommentModerator(w, r)
	if !ok {
		return
	}
	username := mux.Vars(r)["username"]
	var in muteRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&in); err != nil {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return
	}
	mute, err := h.svc.SetMute(username, in.Days, in.Permanent, in.Reason, admin.Username)
	if err != nil {
		writeServiceFailure(w, err)
		return
	}
	out := muteResponse{Username: username}
	if mute != nil {
		out.Muted = true
		out.Permanent = comments.IsPermanentMute(mute.MutedUntil)
		if !out.Permanent {
			out.MutedUntil = &mute.MutedUntil
		}
	}
	_ = handlers.WriteResult(w, http.StatusOK, out)
}

// AdminListCommentMutes lists the users currently muted from commenting.
func (h *Handler) AdminListCommentMutes(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireCommentModerator(w, r); !ok {
		return
	}
	rows, err := h.svc.ListMutes()
	if err != nil {
		writeServiceFailure(w, err)
		return
	}
	out := make([]mutedUserResponse, 0, len(rows))
	for _, row := range rows {
		item := mutedUserResponse{
			Username:  row.Username,
			Permanent: comments.IsPermanentMute(row.MutedUntil),
			Reason:    row.Reason,
			MutedBy:   row.MutedBy,
			MutedAt:   row.CreatedAt,
		}
		if !item.Permanent {
			until := row.MutedUntil
			item.MutedUntil = &until
		}
		out = append(out, item)
	}
	_ = handlers.WriteResult(w, http.StatusOK, out)
}

func (h *Handler) requireUser(w http.ResponseWriter, r *http.Request) (*dusers.User, bool) {
	if h.auth == nil {
		_ = handlers.WriteFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
		return nil, false
	}
	user, authErr := h.auth.CurrentUser(r)
	if authErr != nil {
		_ = authhttp.WriteFailure(w, authErr)
		return nil, false
	}
	return user, true
}

// requireCommentModerator lets admins and active moderators work the
// comment moderation queue. Suspended moderators are refused.
func (h *Handler) requireCommentModerator(w http.ResponseWriter, r *http.Request) (*dusers.User, bool) {
	user, ok := h.requireUser(w, r)
	if !ok {
		return nil, false
	}
	if user.UserType != "ADMIN" && !user.IsActiveModerator() {
		_ = authhttp.WriteFailure(w, &authsvc.AuthError{Kind: authsvc.ErrorKindAdminRequired})
		return nil, false
	}
	return user, true
}

func viewerFromUser(user *dusers.User) comments.Viewer {
	return comments.Viewer{Username: user.Username, IsAdmin: user.UserType == "ADMIN"}
}

func pathInt64(w http.ResponseWriter, r *http.Request, key string) (int64, bool) {
	value, err := strconv.ParseInt(mux.Vars(r)[key], 10, 64)
	if err != nil || value <= 0 {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return 0, false
	}
	return value, true
}

func toCommentResponse(c comments.Comment) commentResponse {
	return commentResponse{
		ID:           c.ID,
		MarketID:     c.MarketID,
		Username:     c.Username,
		Body:         c.Body,
		Likes:        c.LikeCount,
		LikedByMe:    c.LikedByMe,
		ReportedByMe: c.ReportedByMe,
		CreatedAt:    c.CreatedAt,
	}
}

// validationCodes tell the frontend which rule a rejected request broke.
var validationCodes = map[error]string{
	comments.ErrEmptyBody:         "EMPTY",
	comments.ErrBodyTooLong:       "TOO_LONG",
	comments.ErrLinksNotAllowed:   "LINKS_NOT_ALLOWED",
	comments.ErrBlockedWords:      "BLOCKED_WORDS",
	comments.ErrDuplicate:         "DUPLICATE",
	comments.ErrOwnComment:        "OWN_COMMENT",
	comments.ErrAlreadyReported:   "ALREADY_REPORTED",
	comments.ErrInvalidReason:     "INVALID_REASON",
	comments.ErrInvalidAction:     "INVALID_ACTION",
	comments.ErrInvalidMuteLength: "INVALID_MUTE_LENGTH",
}

func writeServiceFailure(w http.ResponseWriter, err error) {
	for target, code := range validationCodes {
		if errors.Is(err, target) {
			_ = handlers.WriteFailureWithDetails(w, http.StatusBadRequest, handlers.ReasonValidationFailed, err.Error(), map[string]any{"code": code})
			return
		}
	}
	switch {
	case errors.Is(err, comments.ErrNotFound):
		_ = handlers.WriteFailure(w, http.StatusNotFound, handlers.ReasonNotFound)
	case errors.Is(err, comments.ErrMarketNotFound):
		_ = handlers.WriteFailure(w, http.StatusNotFound, handlers.ReasonMarketNotFound)
	case errors.Is(err, comments.ErrUserNotFound):
		_ = handlers.WriteFailure(w, http.StatusNotFound, handlers.ReasonUserNotFound)
	case errors.Is(err, comments.ErrRateLimited):
		_ = handlers.WriteFailureWithDetails(w, http.StatusTooManyRequests, handlers.ReasonRateLimited, err.Error(), map[string]any{"code": "RATE_LIMITED"})
	case errors.Is(err, comments.ErrMuted):
		_ = handlers.WriteFailureWithDetails(w, http.StatusForbidden, handlers.ReasonAuthorizationDenied, err.Error(), map[string]any{"code": "MUTED"})
	case errors.Is(err, comments.ErrForbidden):
		_ = handlers.WriteFailure(w, http.StatusForbidden, handlers.ReasonAuthorizationDenied)
	default:
		_ = handlers.WriteFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
	}
}
