package models

import "time"

const (
	CommentStatusVisible = "visible"
	CommentStatusHidden  = "hidden"
	CommentStatusDeleted = "deleted"
)

// MarketComment is a user comment on a market. Rows are never hard-deleted:
// author and admin deletions flip Status so moderation stays auditable.
type MarketComment struct {
	ID          int64      `json:"id" gorm:"primaryKey"`
	MarketID    int64      `json:"marketId" gorm:"not null;index"`
	Username    string     `json:"username" gorm:"not null;index"`
	Body        string     `json:"body" gorm:"type:text;not null"`
	Status      string     `json:"status" gorm:"not null;default:visible;index"`
	LikeCount   int64      `json:"likeCount" gorm:"not null;default:0"`
	ReportCount int64      `json:"reportCount" gorm:"not null;default:0;index"`
	ModeratedBy string     `json:"moderatedBy,omitempty"`
	ModeratedAt *time.Time `json:"moderatedAt,omitempty"`
	CreatedAt   time.Time  `json:"createdAt" gorm:"index"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}

// MarketCommentLike records one user's like on a comment.
type MarketCommentLike struct {
	ID        int64     `json:"id" gorm:"primaryKey"`
	CommentID int64     `json:"commentId" gorm:"not null;uniqueIndex:idx_comment_like_user"`
	Username  string    `json:"username" gorm:"not null;uniqueIndex:idx_comment_like_user"`
	CreatedAt time.Time `json:"createdAt"`
}

// MarketCommentReport records one user's report on a comment.
type MarketCommentReport struct {
	ID        int64     `json:"id" gorm:"primaryKey"`
	CommentID int64     `json:"commentId" gorm:"not null;uniqueIndex:idx_comment_report_user"`
	Username  string    `json:"username" gorm:"not null;uniqueIndex:idx_comment_report_user"`
	Reason    string    `json:"reason" gorm:"not null"`
	CreatedAt time.Time `json:"createdAt"`
}

// CommentMute blocks a user from commenting until MutedUntil.
type CommentMute struct {
	Username   string    `json:"username" gorm:"primaryKey"`
	MutedUntil time.Time `json:"mutedUntil" gorm:"not null"`
	Reason     string    `json:"reason"`
	MutedBy    string    `json:"mutedBy" gorm:"not null"`
	CreatedAt  time.Time `json:"createdAt"`
	UpdatedAt  time.Time `json:"updatedAt"`
}
