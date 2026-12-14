package migrations_test

import (
	"testing"

	"socialpredict/migration/migrations"
	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

func TestMigrateAddMarketCommentsCreatesTables(t *testing.T) {
	db := modelstesting.NewTestDB(t)

	if err := migrations.MigrateAddMarketComments(db); err != nil {
		t.Fatalf("migration failed: %v", err)
	}

	for _, model := range []any{&models.MarketComment{}, &models.MarketCommentLike{}, &models.MarketCommentReport{}, &models.CommentMute{}} {
		if !db.Migrator().HasTable(model) {
			t.Fatalf("expected table for %T", model)
		}
	}
}

func TestMigrateAddMarketCommentsIsIdempotent(t *testing.T) {
	db := modelstesting.NewTestDB(t)
	if err := migrations.MigrateAddMarketComments(db); err != nil {
		t.Fatalf("first migration failed: %v", err)
	}
	if err := migrations.MigrateAddMarketComments(db); err != nil {
		t.Fatalf("second migration failed: %v", err)
	}
}
