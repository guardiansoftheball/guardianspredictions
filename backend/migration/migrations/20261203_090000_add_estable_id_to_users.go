package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddEstableIDToUsers adds the nullable, unique link between a local
// user and their Guardians ID (Estable) identity.
func MigrateAddEstableIDToUsers(db *gorm.DB) error {
	if db.Migrator().HasColumn(&models.User{}, "EstableID") {
		return nil
	}
	if err := db.Migrator().AddColumn(&models.User{}, "EstableID"); err != nil {
		return err
	}
	return db.Exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_estable_id ON users (estable_id)").Error
}

func init() {
	migration.Register("20261203090000", func(db *gorm.DB) error {
		return MigrateAddEstableIDToUsers(db)
	})
}
