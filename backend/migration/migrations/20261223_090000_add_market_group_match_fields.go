package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddMarketGroupMatchFields adds the kick-off and score of sports
// matches. The columns are nullable: other groups do not have them.
func MigrateAddMarketGroupMatchFields(db *gorm.DB) error {
	for _, field := range []string{"StartsAt", "HomeScore", "AwayScore"} {
		if db.Migrator().HasColumn(&models.MarketGroup{}, field) {
			continue
		}
		if err := db.Migrator().AddColumn(&models.MarketGroup{}, field); err != nil {
			return err
		}
	}
	return nil
}

func init() {
	migration.Register("20261223090000", func(db *gorm.DB) error {
		return MigrateAddMarketGroupMatchFields(db)
	})
}
