package models

// All enum-like types are stored as TEXT in SQLite. The constants below are
// the only valid values; the application is responsible for enforcing them.
//
// Each group is grouped under its domain (auth, sales, inventory, system).

// ─── Auth ──────────────────────────────────────────────────────────────────

type Role string

const (
	RoleAdmin   Role = "admin"
	RoleManager Role = "manager"
	RoleCashier Role = "cashier"
	RoleViewer  Role = "viewer"
)

// RoleRank returns the privilege rank for role comparisons in middleware.
// Higher number = more privileged.
func RoleRank(r Role) int {
	switch r {
	case RoleAdmin:
		return 4
	case RoleManager:
		return 3
	case RoleCashier:
		return 2
	case RoleViewer:
		return 1
	}
	return 0
}

// ─── Catalog ───────────────────────────────────────────────────────────────

type ProductStatus string

const (
	ProductStatusGood ProductStatus = "good"
	ProductStatusLow  ProductStatus = "low"
	ProductStatusOut  ProductStatus = "out"
)

type ProductUnit string

const (
	UnitEach  ProductUnit = "each"
	UnitKg    ProductUnit = "kg"
	UnitLiter ProductUnit = "liter"
	UnitPack  ProductUnit = "pack"
)

// ─── Sales ─────────────────────────────────────────────────────────────────

// InvoiceStatus is the single state column on invoices. The application
// recomputes this from the sum of payments whenever a payment is added or
// removed; draft and voided are set explicitly by the user.
type InvoiceStatus string

const (
	InvoiceStatusDraft   InvoiceStatus = "draft"
	InvoiceStatusPosted  InvoiceStatus = "posted"
	InvoiceStatusPartial InvoiceStatus = "partial"
	InvoiceStatusPaid    InvoiceStatus = "paid"
	InvoiceStatusOverdue InvoiceStatus = "overdue"
	InvoiceStatusVoided  InvoiceStatus = "voided"
)

type PaymentMethod string

const (
	PaymentMethodCash     PaymentMethod = "cash"
	PaymentMethodCard     PaymentMethod = "card"
	PaymentMethodTransfer PaymentMethod = "transfer"
	PaymentMethodCredit   PaymentMethod = "credit"
	PaymentMethodOther    PaymentMethod = "other"
)

type PromotionType string

const (
	PromotionTypePercent PromotionType = "percent"
	PromotionTypeFixed   PromotionType = "fixed"
	PromotionTypeBundle  PromotionType = "bundle"
	PromotionTypeBOGO    PromotionType = "bogo"
)

type PromotionScope string

const (
	PromotionScopeAll      PromotionScope = "all"
	PromotionScopeCategory PromotionScope = "category"
	PromotionScopeProducts PromotionScope = "products"
)

type PromotionStatus string

const (
	PromotionStatusDraft     PromotionStatus = "draft"
	PromotionStatusScheduled PromotionStatus = "scheduled"
	PromotionStatusActive    PromotionStatus = "active"
	PromotionStatusExpired   PromotionStatus = "expired"
)

// ─── Inventory ─────────────────────────────────────────────────────────────

type ShipmentStatus string

const (
	ShipmentStatusDraft  ShipmentStatus = "draft"
	ShipmentStatusPosted ShipmentStatus = "posted"
	ShipmentStatusVoided ShipmentStatus = "voided"
)

// LotSource records how a lot came into existence: a posted shipment, the
// initial backfill for pre-system stock, or a positive adjustment.
type LotSource string

const (
	LotSourceShipment   LotSource = "shipment"
	LotSourceInitial    LotSource = "initial"
	LotSourceAdjustment LotSource = "adjustment"
)

// MovementReason classifies a stock_movement. The reference_type column
// further qualifies which entity originated the movement.
type MovementReason string

const (
	MovementReasonShipment   MovementReason = "shipment"
	MovementReasonSale       MovementReason = "sale"
	MovementReasonAdjustment MovementReason = "adjustment"
	MovementReasonReturn     MovementReason = "return"
	MovementReasonWaste      MovementReason = "waste"
	MovementReasonTransfer   MovementReason = "transfer"
)

type MovementReferenceType string

const (
	MovementRefShipment   MovementReferenceType = "shipment"
	MovementRefInvoice    MovementReferenceType = "invoice"
	MovementRefAdjustment MovementReferenceType = "adjustment"
)

type AdjustmentReason string

const (
	AdjustmentReasonDamaged    AdjustmentReason = "damaged"
	AdjustmentReasonExpired    AdjustmentReason = "expired"
	AdjustmentReasonTheft      AdjustmentReason = "theft"
	AdjustmentReasonCorrection AdjustmentReason = "correction"
	AdjustmentReasonReturn     AdjustmentReason = "return"
	AdjustmentReasonOther      AdjustmentReason = "other"
)

// ─── System ────────────────────────────────────────────────────────────────

type NotificationType string

const (
	NotificationTypeLowStock  NotificationType = "low_stock"
	NotificationTypeOverdue   NotificationType = "overdue"
	NotificationTypeExpiring  NotificationType = "expiring"
	NotificationTypeSystem    NotificationType = "system"
	NotificationTypeInsight   NotificationType = "insight"
	NotificationTypeWelcome   NotificationType = "welcome"
)

type NotificationLevel string

const (
	NotificationLevelInfo     NotificationLevel = "info"
	NotificationLevelWarning  NotificationLevel = "warning"
	NotificationLevelCritical NotificationLevel = "critical"
)

type AuditAction string

const (
	AuditActionCreate AuditAction = "create"
	AuditActionUpdate AuditAction = "update"
	AuditActionDelete AuditAction = "delete"
	AuditActionLogin  AuditAction = "login"
	AuditActionLogout AuditAction = "logout"
	AuditActionVoid   AuditAction = "void"
)

type ChatRole string

const (
	ChatRoleUser      ChatRole = "user"
	ChatRoleAssistant ChatRole = "assistant"
	ChatRoleTool      ChatRole = "tool"
)

type InsightKind string

const (
	InsightKindDailySummary       InsightKind = "daily_summary"
	InsightKindWeeklySummary      InsightKind = "weekly_summary"
	InsightKindLowStockAdvisory   InsightKind = "low_stock_advisory"
	InsightKindExpiringAdvisory   InsightKind = "expiring_advisory"
	InsightKindSalesAnomaly       InsightKind = "sales_anomaly"
)

type InsightStatus string

const (
	InsightStatusPending InsightStatus = "pending"
	InsightStatusRunning InsightStatus = "running"
	InsightStatusReady   InsightStatus = "ready"
	InsightStatusFailed  InsightStatus = "failed"
)

type ConfigValueType string

const (
	ConfigTypeString ConfigValueType = "string"
	ConfigTypeInt    ConfigValueType = "int"
	ConfigTypeFloat  ConfigValueType = "float"
	ConfigTypeBool   ConfigValueType = "bool"
	ConfigTypeJSON   ConfigValueType = "json"
)
