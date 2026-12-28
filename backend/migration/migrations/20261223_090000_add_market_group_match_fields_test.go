package migrations_test

import (
	"testing"

	"socialpredict/migration/migrations"
	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

func TestMigrateAddMarketGroupMatchFields(t *testing.T) {
	db := modelstesting.NewTestDB(t)
	if err := db.Exec("CREATE TABLE market_groups (id integer primary key)").Error; err != nil {
		t.Fatalf("create old table: %v", err)
	}
	// Twice, to check it is idempotent.
	for range 2 {
		if err := migrations.MigrateAddMarketGroupMatchFields(db); err != nil {
			t.Fatalf("migration failed: %v", err)
		}
	}
	for _, column := range []string{"starts_at", "home_score", "away_score"} {
		if !db.Migrator().HasColumn(&models.MarketGroup{}, column) {
			t.Fatalf("missing column %s", column)
		}
	}
}
