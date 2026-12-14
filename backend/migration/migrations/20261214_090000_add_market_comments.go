package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddMarketComments adds market comments plus the like, report and
// mute tables used to moderate them.
func MigrateAddMarketComments(db *gorm.DB) error {
	return db.AutoMigrate(
		&models.MarketComment{},
		&models.MarketCommentLike{},
		&models.MarketCommentReport{},
		&models.CommentMute{},
	)
}

func init() {
	migration.Register("20261214090000", func(db *gorm.DB) error {
		return MigrateAddMarketComments(db)
	})
}
