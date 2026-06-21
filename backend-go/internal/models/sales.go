package models

import (
	"database/sql"
	"time"
)

// Invoice is a sale. The single Status column collapses both the lifecycle
// (draft / posted / voided) and the payment state (partial / paid / overdue).
// The application recomputes Status whenever a Payment row is created or
// deleted in the same transaction:
//
//	sum(payments.amount) >= total                → paid
//	sum(payments.amount) >  0 (and < total)      → partial
//	due_at < now() and not fully paid            → overdue
//	otherwise (state was posted, no payments)    → posted
//	(draft and voided are set explicitly)
type Invoice struct {
	ID            uint64         `gorm:"primaryKey" json:"id"`
	Code          string         `gorm:"size:32;uniqueIndex;not null" json:"code"`
	CustomerName  string         `gorm:"size:255" json:"customer_name"`
	IssuedAt      time.Time      `gorm:"not null;index" json:"issued_at"`
	Subtotal      float64        `gorm:"not null" json:"subtotal"`
	TaxRate       float64        `gorm:"default:15;not null" json:"tax_rate"`
	Tax           float64        `gorm:"not null" json:"tax"`
	Discount      float64        `gorm:"default:0;not null" json:"discount"`
	Total         float64        `gorm:"not null" json:"total"`
	COGS          float64        `gorm:"not null;column:cogs" json:"cogs"`
	GrossProfit   float64        `gorm:"not null;column:gross_profit" json:"gross_profit"`
	Status        InvoiceStatus  `gorm:"size:16;default:posted;not null;index" json:"status"`
	DueAt         *time.Time     `gorm:"index" json:"due_at"`
	CreatedByID   sql.NullInt64  `gorm:"column:created_by" json:"created_by"`
	Notes         string         `gorm:"type:text" json:"notes"`
	CreatedAt     time.Time      `json:"created_at"`
	UpdatedAt     time.Time      `json:"updated_at"`

	Items    []InvoiceItem `gorm:"foreignKey:InvoiceID;constraint:OnDelete:CASCADE" json:"items,omitempty"`
	Payments []Payment     `gorm:"foreignKey:InvoiceID;constraint:OnDelete:CASCADE" json:"payments,omitempty"`
}

func (Invoice) TableName() string { return "invoices" }

// InvoiceItem is one line on a sale. unit_price is snapshotted from the
// product at the moment of sale so historical totals stay stable.
type InvoiceItem struct {
	ID           uint64  `gorm:"primaryKey" json:"id"`
	InvoiceID    uint64  `gorm:"not null;index;constraint:OnDelete:CASCADE" json:"invoice_id"`
	ProductID    uint64  `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"product_id"`
	Qty          int     `gorm:"not null" json:"qty"`
	UnitPrice    float64 `gorm:"not null" json:"unit_price"`
	LineDiscount float64 `gorm:"default:0;not null" json:"line_discount"`
	LineTotal    float64 `gorm:"not null" json:"line_total"`

	Product      *Product                  `gorm:"foreignKey:ProductID;references:ID" json:"product,omitempty"`
	Consumptions []InvoiceItemConsumption `gorm:"foreignKey:InvoiceItemID;constraint:OnDelete:CASCADE" json:"consumptions,omitempty"`
}

func (InvoiceItem) TableName() string { return "invoice_items" }

// Payment is one settlement against an invoice. An invoice can be paid in
// multiple installments via several Payment rows. The application keeps
// Invoice.Status consistent with the sum of these rows.
type Payment struct {
	ID           uint64        `gorm:"primaryKey" json:"id"`
	InvoiceID    uint64        `gorm:"not null;index;constraint:OnDelete:CASCADE" json:"invoice_id"`
	Amount       float64       `gorm:"not null" json:"amount"`
	Method       PaymentMethod `gorm:"size:16;not null;index" json:"method"`
	Reference    string        `gorm:"size:64" json:"reference"`
	PaidAt       time.Time     `gorm:"not null;index" json:"paid_at"`
	ReceivedByID sql.NullInt64 `gorm:"column:received_by" json:"received_by"`
	Notes        string        `gorm:"size:255" json:"notes"`
	CreatedAt    time.Time     `json:"created_at"`

	Invoice *Invoice `gorm:"foreignKey:InvoiceID;references:ID" json:"invoice,omitempty"`
}

func (Payment) TableName() string { return "payments" }

// Promotion is a price reduction targeting either everything (Scope=all),
// a single category (Scope=category, CategoryID set), or a curated product
// list (Scope=products, see PromotionProduct join rows).
type Promotion struct {
	ID          uint64           `gorm:"primaryKey" json:"id"`
	Name        string           `gorm:"size:255;not null" json:"name"`
	Type        PromotionType    `gorm:"size:16;default:percent;not null" json:"type"`
	Value       float64          `gorm:"not null" json:"value"`
	Scope       PromotionScope   `gorm:"size:16;default:all;not null" json:"scope"`
	CategoryID  *uint64          `gorm:"index;constraint:OnDelete:SET NULL" json:"category_id,omitempty"`
	Status      PromotionStatus  `gorm:"size:16;default:draft;not null;index" json:"status"`
	StartsAt    *time.Time       `gorm:"index" json:"starts_at"`
	ExpiresAt   *time.Time       `gorm:"index" json:"expires_at"`
	Reach       int              `gorm:"default:0;not null" json:"reach"`
	CreatedByID sql.NullInt64    `gorm:"column:created_by" json:"created_by"`
	CreatedAt   time.Time        `json:"created_at"`
	UpdatedAt   time.Time        `json:"updated_at"`

	Category *Category          `gorm:"foreignKey:CategoryID;references:ID" json:"category,omitempty"`
	Products []PromotionProduct `gorm:"foreignKey:PromotionID;constraint:OnDelete:CASCADE" json:"products,omitempty"`
}

func (Promotion) TableName() string { return "promotions" }

// PromotionProduct is the M:N join between promotions and products. Only
// consulted when the parent Promotion.Scope == "products".
type PromotionProduct struct {
	PromotionID uint64 `gorm:"primaryKey;index" json:"promotion_id"`
	ProductID   uint64 `gorm:"primaryKey;index" json:"product_id"`

	Product *Product `gorm:"foreignKey:ProductID;references:ID" json:"product,omitempty"`
}

func (PromotionProduct) TableName() string { return "promotion_products" }
