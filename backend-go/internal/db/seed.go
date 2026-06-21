package db

import (
	"database/sql"
	"log"
	"time"

	"github.com/blockstore/api/internal/models"
	"gorm.io/gorm"
)

// Seed inserts initial demo data for a fresh install. It is a no-op if the
// users table already has rows, which is the marker for "already seeded".
//
// The seed builds the catalog top-down (categories → suppliers → products)
// because of the new foreign-key constraints, then adds a handful of
// invoices/payments/promotions/notifications so the UI has something to
// show on first run. Password for every demo user is "admin123".
func Seed(db *gorm.DB) {
	var n int64
	db.Model(&models.User{}).Count(&n)
	if n > 0 {
		return
	}

	const adminHash = "$2b$10$uVKKI7ukRupEocNu3fFHOO2EvG7IkYEsAZVhT6XaazxXXr.QvWe42"

	err := db.Transaction(func(tx *gorm.DB) error {
		// ── Users ──
		users := []models.User{
			{Username: "admin", PasswordHash: adminHash, FullName: "مدير النظام", Role: models.RoleAdmin, IsActive: true},
			{Username: "manager", PasswordHash: adminHash, FullName: "مدير المتجر", Role: models.RoleManager, IsActive: true},
			{Username: "cashier", PasswordHash: adminHash, FullName: "كاشير", Role: models.RoleCashier, IsActive: true},
		}
		if err := tx.Create(&users).Error; err != nil {
			return err
		}

		// ── Categories ──
		categories := []models.Category{
			{Name: "حبوب", Slug: "grains", Icon: "wheat", SortOrder: 1, IsActive: true},
			{Name: "زيوت", Slug: "oils", Icon: "droplet", SortOrder: 2, IsActive: true},
			{Name: "مشروبات", Slug: "drinks", Icon: "cup-soda", SortOrder: 3, IsActive: true},
			{Name: "ألبان", Slug: "dairy", Icon: "milk", SortOrder: 4, IsActive: true},
			{Name: "معلبات", Slug: "canned", Icon: "package", SortOrder: 5, IsActive: true},
		}
		if err := tx.Create(&categories).Error; err != nil {
			return err
		}
		catID := map[string]uint64{}
		for _, c := range categories {
			catID[c.Name] = c.ID
		}

		// ── Suppliers ──
		suppliers := []models.Supplier{
			{Name: "مطاحن النور", IsActive: true},
			{Name: "شركة الجودة", IsActive: true},
			{Name: "مصنع الحلاوة", IsActive: true},
			{Name: "ينابيع الجبل", IsActive: true},
			{Name: "مزارع الأمانة", IsActive: true},
			{Name: "حدائق الخير", IsActive: true},
			{Name: "بستان الشاي", IsActive: true},
			{Name: "مطاحن الذهب", IsActive: true},
		}
		if err := tx.Create(&suppliers).Error; err != nil {
			return err
		}
		supID := map[string]uint64{}
		for _, s := range suppliers {
			supID[s.Name] = s.ID
		}

		// ── Products ──
		products := []models.Product{
			{SKU: "INV001", Name: "أرز بسمتي 5كج", CategoryID: catID["حبوب"], SupplierID: supID["مطاحن النور"], Quantity: 145, MinQty: 50, Price: 38.00},
			{SKU: "INV002", Name: "زيت الذرة 1.8ل", CategoryID: catID["زيوت"], SupplierID: supID["شركة الجودة"], Quantity: 28, MinQty: 30, Price: 22.00},
			{SKU: "INV003", Name: "سكر أبيض 2كج", CategoryID: catID["حبوب"], SupplierID: supID["مصنع الحلاوة"], Quantity: 0, MinQty: 40, Price: 14.00},
			{SKU: "INV004", Name: "مياه معدنية 12ق", CategoryID: catID["مشروبات"], SupplierID: supID["ينابيع الجبل"], Quantity: 210, MinQty: 60, Price: 18.00},
			{SKU: "INV005", Name: "حليب كامل 1ل", CategoryID: catID["ألبان"], SupplierID: supID["مزارع الأمانة"], Quantity: 42, MinQty: 40, Price: 8.00, TracksExpiration: true},
			{SKU: "INV006", Name: "معجون طماطم 400ج", CategoryID: catID["معلبات"], SupplierID: supID["حدائق الخير"], Quantity: 15, MinQty: 30, Price: 7.00},
			{SKU: "INV007", Name: "شاي أخضر 100", CategoryID: catID["مشروبات"], SupplierID: supID["بستان الشاي"], Quantity: 88, MinQty: 20, Price: 25.00},
			{SKU: "INV008", Name: "دقيق أبيض 1كج", CategoryID: catID["حبوب"], SupplierID: supID["مطاحن الذهب"], Quantity: 0, MinQty: 50, Price: 9.00},
		}
		if err := tx.Create(&products).Error; err != nil {
			return err
		}

		// ── Synthetic 'initial' lots so demo stock can actually be sold ──
		// The new model uses Source=LotSourceInitial with shipment_item_id=NULL
		// instead of the v1 sentinel of 0.
		anySupplier := suppliers[0].ID
		now := time.Now()
		var lots []models.Lot
		for _, p := range products {
			if p.Quantity <= 0 {
				continue
			}
			lots = append(lots, models.Lot{
				ProductID:    p.ID,
				SupplierID:   anySupplier,
				Source:       models.LotSourceInitial,
				ReceivedAt:   now,
				OriginalQty:  p.Quantity,
				RemainingQty: p.Quantity,
				UnitCost:     p.Price * 0.6,
			})
		}
		if len(lots) > 0 {
			if err := tx.Create(&lots).Error; err != nil {
				return err
			}
		}

		// ── Invoices + Payments for demo dashboard ──
		mustTime := func(s string) time.Time {
			t, _ := time.Parse("2006-01-02 15:04:05", s)
			return t
		}
		by := func(id int64) sql.NullInt64 { return sql.NullInt64{Int64: id, Valid: true} }
		timePtr := func(s string) *time.Time { t := mustTime(s); return &t }

		invoices := []models.Invoice{
			{Code: "#2041", CustomerName: "عمر الشريف", IssuedAt: mustTime("2026-05-01 14:23:00"), Subtotal: 736.52, TaxRate: 15, Tax: 110.48, Total: 847.00, Status: models.InvoiceStatusPaid, CreatedByID: by(1)},
			{Code: "#2040", CustomerName: "فاطمة العلي", IssuedAt: mustTime("2026-04-30 11:05:00"), Subtotal: 271.30, TaxRate: 15, Tax: 40.70, Total: 312.00, Status: models.InvoiceStatusPaid, CreatedByID: by(3)},
			{Code: "#2039", CustomerName: "شركة الأمل", IssuedAt: mustTime("2026-04-30 09:15:00"), Subtotal: 2469.57, TaxRate: 15, Tax: 370.43, Total: 2840.00, Status: models.InvoiceStatusPosted, CreatedByID: by(2)},
			{Code: "#2038", CustomerName: "أحمد محمد", IssuedAt: mustTime("2026-04-29 17:42:00"), Subtotal: 135.65, TaxRate: 15, Tax: 20.35, Total: 156.00, Status: models.InvoiceStatusPaid, CreatedByID: by(3)},
			{Code: "#2037", CustomerName: "مؤسسة النجاح", IssuedAt: mustTime("2026-04-29 10:30:00"), Subtotal: 4434.78, TaxRate: 15, Tax: 665.22, Total: 5100.00, Status: models.InvoiceStatusOverdue, CreatedByID: by(2)},
			{Code: "#2036", CustomerName: "سارة القحطاني", IssuedAt: mustTime("2026-04-28 13:50:00"), Subtotal: 425.22, TaxRate: 15, Tax: 63.78, Total: 489.00, Status: models.InvoiceStatusPaid, CreatedByID: by(3)},
		}
		if err := tx.Create(&invoices).Error; err != nil {
			return err
		}

		// Auto-create matching payment rows for invoices marked paid.
		var payments []models.Payment
		for _, inv := range invoices {
			if inv.Status != models.InvoiceStatusPaid {
				continue
			}
			payments = append(payments, models.Payment{
				InvoiceID: inv.ID,
				Amount:    inv.Total,
				Method:    models.PaymentMethodCash,
				PaidAt:    inv.IssuedAt,
			})
		}
		if len(payments) > 0 {
			if err := tx.Create(&payments).Error; err != nil {
				return err
			}
		}

		// ── Promotions ──
		promos := []models.Promotion{
			{Name: "خصم نهاية الأسبوع", Type: models.PromotionTypePercent, Value: 15.00, Scope: models.PromotionScopeCategory, CategoryID: ptr(catID["مشروبات"]), Status: models.PromotionStatusActive, Reach: 320, StartsAt: timePtr("2026-05-01 00:00:00"), ExpiresAt: timePtr("2026-05-05 23:59:59"), CreatedByID: by(1)},
			{Name: "اشتر 2 واحصل على 1", Type: models.PromotionTypeBundle, Value: 1.00, Scope: models.PromotionScopeCategory, CategoryID: ptr(catID["حبوب"]), Status: models.PromotionStatusActive, Reach: 180, StartsAt: timePtr("2026-05-01 00:00:00"), ExpiresAt: timePtr("2026-05-10 23:59:59"), CreatedByID: by(1)},
			{Name: "تخفيض منتهي الصلاحية", Type: models.PromotionTypePercent, Value: 30.00, Scope: models.PromotionScopeCategory, CategoryID: ptr(catID["ألبان"]), Status: models.PromotionStatusScheduled, Reach: 0, StartsAt: timePtr("2026-05-10 00:00:00"), ExpiresAt: timePtr("2026-05-15 23:59:59"), CreatedByID: by(1)},
			{Name: "عرض الأسرة الكبيرة", Type: models.PromotionTypeFixed, Value: 25.00, Scope: models.PromotionScopeAll, Status: models.PromotionStatusExpired, Reach: 540, StartsAt: timePtr("2026-04-15 00:00:00"), ExpiresAt: timePtr("2026-04-28 23:59:59"), CreatedByID: by(1)},
		}
		if err := tx.Create(&promos).Error; err != nil {
			return err
		}

		// ── Store config (with value_type) ──
		cfgs := []models.StoreConfig{
			{Key: "store_name", Value: "Block بقالة", ValueType: models.ConfigTypeString, UpdatedBy: by(1)},
			{Key: "store_address", Value: "الرياض، حي الملقا", ValueType: models.ConfigTypeString, UpdatedBy: by(1)},
			{Key: "store_phone", Value: "+966 50 000 0000", ValueType: models.ConfigTypeString, UpdatedBy: by(1)},
			{Key: "store_email", Value: "info@block.sa", ValueType: models.ConfigTypeString, UpdatedBy: by(1)},
			{Key: "alert_low_stock_enabled", Value: "1", ValueType: models.ConfigTypeBool, UpdatedBy: by(1)},
			{Key: "alert_overdue_enabled", Value: "1", ValueType: models.ConfigTypeBool, UpdatedBy: by(1)},
			{Key: "daily_report_enabled", Value: "0", ValueType: models.ConfigTypeBool, UpdatedBy: by(1)},
			{Key: "tax_rate_percent", Value: "15", ValueType: models.ConfigTypeFloat, UpdatedBy: by(1)},
			{Key: "currency", Value: "ر.س", ValueType: models.ConfigTypeString, UpdatedBy: by(1)},
		}
		if err := tx.Create(&cfgs).Error; err != nil {
			return err
		}

		// ── Notifications (without the v1 ReadBy blob) ──
		notifs := []models.Notification{
			{Type: models.NotificationTypeLowStock, Title: "منتجات تحت الحد الأدنى", Message: "3 منتجات تحتاج إعادة طلب", Level: models.NotificationLevelWarning, TargetRole: "manager", LinkURL: "/products?status=low"},
			{Type: models.NotificationTypeOverdue, Title: "فاتورة متأخرة", Message: "فاتورة #2037 متأخرة عن السداد", Level: models.NotificationLevelCritical, TargetRole: "manager", LinkURL: "/invoices/5"},
			{Type: models.NotificationTypeWelcome, Title: "مرحبا بك في Block", Message: "النظام جاهز للاستخدام", Level: models.NotificationLevelInfo, TargetRole: "all"},
		}
		if err := tx.Create(&notifs).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		log.Fatalf("seed: %v", err)
	}
	log.Println("seeded demo data (users + categories + suppliers + products + lots + invoices + payments + promotions)")
}

func ptr[T any](v T) *T { return &v }
