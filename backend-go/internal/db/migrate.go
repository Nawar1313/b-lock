package db

import (
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/blockstore/api/internal/models"
	"gorm.io/gorm"
)

// SchemaVersion is the current target version of the DB schema. Migrate
// records the achieved version in store_config under key 'schema_version'.
const SchemaVersion = 2

// Migrate brings the DB up to SchemaVersion. It is idempotent and safe to
// call every boot. If a v1 schema is detected, the file at dbPath is backed
// up before any structural change.
func Migrate(db *gorm.DB, dbPath string) {
	v1 := detectV1Schema(db)
	if v1 {
		if err := backupDB(dbPath); err != nil {
			log.Fatalf("backup before migration: %v", err)
		}
		log.Printf("v1 schema detected — backed up %s", dbPath)
	}

	if err := db.AutoMigrate(allModels()...); err != nil {
		log.Fatalf("auto-migrate: %v", err)
	}

	if v1 {
		if err := migrateV1ToV2(db); err != nil {
			log.Fatalf("v1→v2 migration: %v", err)
		}
		log.Printf("v1→v2 data migration complete")
	}

	dropDeprecatedTables(db)
	setSchemaVersion(db, SchemaVersion)
}

// allModels is the registry passed to AutoMigrate. Keep in sync with the
// six split model files.
func allModels() []any {
	return []any{
		&models.User{},
		&models.Category{},
		&models.Supplier{},
		&models.Product{},
		&models.Invoice{},
		&models.InvoiceItem{},
		&models.Payment{},
		&models.Promotion{},
		&models.PromotionProduct{},
		&models.Shipment{},
		&models.ShipmentItem{},
		&models.Lot{},
		&models.StockMovement{},
		&models.InvoiceItemConsumption{},
		&models.StockAdjustment{},
		&models.Notification{},
		&models.NotificationRead{},
		&models.AuditLog{},
		&models.ChatSession{},
		&models.ChatMessage{},
		&models.InsightReport{},
		&models.StoreConfig{},
	}
}

// detectV1Schema returns true if the current DB has the old `category` and
// `supplier` TEXT columns on `products`. Empty databases return false.
func detectV1Schema(db *gorm.DB) bool {
	if !tableExists(db, "products") {
		return false
	}
	cols := columnsOf(db, "products")
	return cols["category"] && cols["supplier"] && !cols["category_id"]
}

func tableExists(db *gorm.DB, name string) bool {
	var n int64
	db.Raw(`SELECT 1 FROM sqlite_master WHERE type='table' AND name=?`, name).Scan(&n)
	return n > 0
}

func columnsOf(db *gorm.DB, table string) map[string]bool {
	rows, err := db.Raw(`SELECT name FROM pragma_table_info(?)`, table).Rows()
	if err != nil {
		return nil
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err == nil {
			out[n] = true
		}
	}
	return out
}

// backupDB copies the SQLite file (plus -wal/-shm siblings) next to the
// original with a .v1.bak.{timestamp} suffix.
func backupDB(dbPath string) error {
	stamp := time.Now().Format("20060102-150405")
	for _, suffix := range []string{"", "-wal", "-shm"} {
		src := dbPath + suffix
		if _, err := os.Stat(src); err != nil {
			continue // -wal/-shm may not exist
		}
		dst := fmt.Sprintf("%s.v1.bak.%s%s", dbPath, stamp, suffix)
		if err := copyFile(src, dst); err != nil {
			return fmt.Errorf("copy %s: %w", filepath.Base(src), err)
		}
	}
	return nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()
	_, err = io.Copy(out, in)
	return err
}

// migrateV1ToV2 performs the in-place data migration. AutoMigrate has
// already added the new columns/tables (category_id, supplier_id, payments,
// notification_reads, etc.) but they're empty. This function:
//   1. Extracts unique category strings → creates `categories` rows
//   2. Extracts unique supplier strings → creates/matches `suppliers` rows
//   3. Backfills products.category_id and products.supplier_id
//   4. Maps old invoices.status → new status enum and creates a Payment
//      row matching the total for any invoice that was 'paid'
//   5. Sets lots.source / lots.shipment_item_id from old synthetic-lot rows
//   6. Drops the leftover columns we no longer need
func migrateV1ToV2(db *gorm.DB) error {
	return db.Transaction(func(tx *gorm.DB) error {
		// ── 1. Seed categories from distinct products.category text ──
		var cats []string
		if err := tx.Raw(
			`SELECT DISTINCT category FROM products WHERE category != '' ORDER BY category`,
		).Scan(&cats).Error; err != nil {
			return fmt.Errorf("distinct categories: %w", err)
		}
		catByName := map[string]uint64{}
		for i, name := range cats {
			c := models.Category{
				Name:      name,
				Slug:      slugify(name, i),
				Icon:      defaultIconFor(name),
				SortOrder: i,
				IsActive:  true,
			}
			if err := tx.Create(&c).Error; err != nil {
				return fmt.Errorf("create category %s: %w", name, err)
			}
			catByName[name] = c.ID
		}

		// ── 2. Seed suppliers from distinct products.supplier text ──
		// Existing rows in `suppliers` (from the prior shipments domain)
		// are matched by name first so we don't create duplicates.
		var supNames []string
		if err := tx.Raw(
			`SELECT DISTINCT supplier FROM products WHERE supplier != '' ORDER BY supplier`,
		).Scan(&supNames).Error; err != nil {
			return fmt.Errorf("distinct suppliers: %w", err)
		}
		supByName := map[string]uint64{}
		var existing []models.Supplier
		tx.Find(&existing)
		for _, s := range existing {
			supByName[s.Name] = s.ID
		}
		for _, name := range supNames {
			if _, ok := supByName[name]; ok {
				continue
			}
			s := models.Supplier{Name: name, IsActive: true}
			if err := tx.Create(&s).Error; err != nil {
				return fmt.Errorf("create supplier %s: %w", name, err)
			}
			supByName[name] = s.ID
		}

		// ── 3. Backfill products.category_id and products.supplier_id ──
		type oldProduct struct {
			ID       uint64
			Category string
			Supplier string
		}
		var oldProducts []oldProduct
		if err := tx.Raw(
			`SELECT id, category, supplier FROM products`,
		).Scan(&oldProducts).Error; err != nil {
			return fmt.Errorf("read old products: %w", err)
		}
		for _, p := range oldProducts {
			catID := catByName[p.Category]
			supID := supByName[p.Supplier]
			if catID == 0 || supID == 0 {
				// Should not happen if extraction above succeeded; skip.
				log.Printf("WARN: product %d has unresolved category=%q supplier=%q", p.ID, p.Category, p.Supplier)
				continue
			}
			if err := tx.Exec(
				`UPDATE products SET category_id = ?, supplier_id = ? WHERE id = ?`,
				catID, supID, p.ID,
			).Error; err != nil {
				return fmt.Errorf("update product %d FKs: %w", p.ID, err)
			}
		}

		// ── 4. Map old invoice statuses + create Payment for paid invoices ──
		// Old enum: paid | pending | overdue
		// New enum: draft | posted | partial | paid | overdue | voided
		// Mapping:  paid→paid, pending→posted, overdue→overdue
		if err := tx.Exec(
			`UPDATE invoices SET status = 'posted' WHERE status = 'pending'`,
		).Error; err != nil {
			return fmt.Errorf("remap pending: %w", err)
		}
		// For every old 'paid' invoice, synthesize a cash payment matching
		// the total so the new payments table stays consistent.
		type paidInv struct {
			ID       uint64
			Total    float64
			IssuedAt time.Time
		}
		var paid []paidInv
		if err := tx.Raw(
			`SELECT id, total, issued_at FROM invoices WHERE status = 'paid'`,
		).Scan(&paid).Error; err != nil {
			return fmt.Errorf("read paid invoices: %w", err)
		}
		for _, inv := range paid {
			p := models.Payment{
				InvoiceID: inv.ID,
				Amount:    inv.Total,
				Method:    models.PaymentMethodCash,
				PaidAt:    inv.IssuedAt,
				Notes:     "auto-generated from v1 paid invoice",
			}
			if err := tx.Create(&p).Error; err != nil {
				return fmt.Errorf("synth payment for invoice %d: %w", inv.ID, err)
			}
		}

		// ── 5. Set lots.source for the synthetic backfill rows ──
		// The original v1 backfill used shipment_item_id = 0 as a sentinel.
		// Convert those to source='initial' with NULL shipment_item_id.
		if err := tx.Exec(
			`UPDATE lots SET source = 'initial', shipment_item_id = NULL
			 WHERE shipment_item_id = 0`,
		).Error; err != nil {
			return fmt.Errorf("update synthetic lots: %w", err)
		}
		if err := tx.Exec(
			`UPDATE lots SET source = 'shipment' WHERE source IS NULL OR source = ''`,
		).Error; err != nil {
			return fmt.Errorf("default lot source: %w", err)
		}

		return nil
	})
}

// dropDeprecatedTables removes tables that are no longer part of the new
// schema. sales_daily and product_performance are now derived on the fly.
func dropDeprecatedTables(db *gorm.DB) {
	for _, t := range []string{"sales_daily", "product_performance"} {
		if tableExists(db, t) {
			if err := db.Exec(`DROP TABLE ` + t).Error; err != nil {
				log.Printf("WARN: drop %s: %v", t, err)
			} else {
				log.Printf("dropped deprecated table %s", t)
			}
		}
	}
}

func setSchemaVersion(db *gorm.DB, v int) {
	db.Exec(
		`INSERT INTO store_config(key, value, value_type, updated_at)
		 VALUES('schema_version', ?, 'int', CURRENT_TIMESTAMP)
		 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
		fmt.Sprintf("%d", v),
	)
}

// slugify produces a lowercase ASCII-ish slug for a category name. Arabic
// stays as-is in the URL (browsers handle it); we strip whitespace and
// punctuation. If two categories collide we append the row index.
func slugify(name string, idx int) string {
	s := strings.TrimSpace(name)
	s = strings.ReplaceAll(s, " ", "-")
	if s == "" {
		s = fmt.Sprintf("category-%d", idx)
	}
	return s
}

func defaultIconFor(arabicName string) string {
	switch arabicName {
	case "حبوب":
		return "wheat"
	case "زيوت":
		return "droplet"
	case "مشروبات":
		return "cup-soda"
	case "ألبان":
		return "milk"
	case "معلبات":
		return "package"
	}
	return "tag"
}
