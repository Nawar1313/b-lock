package models

import (
	"database/sql"
	"time"
)

// Shipment is a delivery received from a supplier. Each ShipmentItem becomes
// exactly one Lot in the inventory pool.
type Shipment struct {
	ID             uint64         `gorm:"primaryKey" json:"id"`
	Code           string         `gorm:"size:32;uniqueIndex;not null" json:"code"`
	SupplierID     uint64         `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"supplier_id"`
	ReceivedAt     time.Time      `gorm:"not null;index" json:"received_at"`
	ReceivedByID   sql.NullInt64  `gorm:"column:received_by" json:"received_by"`
	TotalCost      float64        `gorm:"not null" json:"total_cost"`
	Status         ShipmentStatus `gorm:"size:16;default:posted;not null;index" json:"status"`
	Notes          string         `gorm:"type:text" json:"notes"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`

	Supplier *Supplier      `gorm:"foreignKey:SupplierID;references:ID" json:"supplier,omitempty"`
	Items    []ShipmentItem `gorm:"foreignKey:ShipmentID;constraint:OnDelete:CASCADE" json:"items,omitempty"`
}

func (Shipment) TableName() string { return "shipments" }

// ShipmentItem is one line on a received shipment. Creating one in a posted
// shipment produces exactly one Lot row with the same quantity and cost.
type ShipmentItem struct {
	ID             uint64     `gorm:"primaryKey" json:"id"`
	ShipmentID     uint64     `gorm:"not null;index;constraint:OnDelete:CASCADE" json:"shipment_id"`
	ProductID      uint64     `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"product_id"`
	Qty            int        `gorm:"not null" json:"qty"`
	UnitCost       float64    `gorm:"not null" json:"unit_cost"`
	LineTotal      float64    `gorm:"not null" json:"line_total"`
	ExpirationDate *time.Time `gorm:"index" json:"expiration_date"`
	Weight         float64    `json:"weight"`
	Notes          string     `gorm:"size:255" json:"notes"`

	Product *Product `gorm:"foreignKey:ProductID;references:ID" json:"product,omitempty"`
}

func (ShipmentItem) TableName() string { return "shipment_items" }

// Lot is the atomic unit of inventory consumed by sales. One lot per
// ShipmentItem (or one synthetic lot per migrated/adjusted batch).
//
// FIFO ordering for AllocateFIFO: expiration_date ASC NULLS LAST, then
// received_at ASC. The composite index idx_lot_product_exp supports it.
//
// ShipmentItemID is nullable because lots can also originate from initial
// backfill (pre-system stock) or positive stock adjustments; Source records
// which case applies.
type Lot struct {
	ID             uint64        `gorm:"primaryKey" json:"id"`
	ProductID      uint64        `gorm:"not null;index:idx_lot_product_exp,priority:1;constraint:OnDelete:RESTRICT" json:"product_id"`
	ShipmentItemID sql.NullInt64 `gorm:"index;column:shipment_item_id" json:"shipment_item_id"`
	SupplierID     uint64        `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"supplier_id"`
	Source         LotSource     `gorm:"size:16;default:shipment;not null" json:"source"`
	ReceivedAt     time.Time     `gorm:"not null;index" json:"received_at"`
	ExpirationDate *time.Time    `gorm:"index:idx_lot_product_exp,priority:2" json:"expiration_date"`
	OriginalQty    int           `gorm:"not null" json:"original_qty"`
	RemainingQty   int           `gorm:"not null;index" json:"remaining_qty"`
	UnitCost       float64       `gorm:"not null" json:"unit_cost"`
	CreatedAt      time.Time     `json:"created_at"`

	Product *Product `gorm:"foreignKey:ProductID;references:ID" json:"product,omitempty"`
}

func (Lot) TableName() string { return "lots" }

// StockMovement is the immutable audit trail of every quantity change.
// The (reference_type, reference_id) pair points back to the originating
// shipment, invoice, or adjustment.
type StockMovement struct {
	ID            uint64                `gorm:"primaryKey" json:"id"`
	ProductID     uint64                `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"product_id"`
	LotID         sql.NullInt64         `gorm:"index;column:lot_id" json:"lot_id"`
	QtyDelta      int                   `gorm:"not null" json:"qty_delta"`
	Reason        MovementReason        `gorm:"size:16;not null;index" json:"reason"`
	ReferenceType MovementReferenceType `gorm:"size:16;not null" json:"reference_type"`
	ReferenceID   uint64                `gorm:"not null" json:"reference_id"`
	UserID        sql.NullInt64         `gorm:"column:user_id" json:"user_id"`
	Notes         string                `gorm:"size:255" json:"notes"`
	CreatedAt     time.Time             `gorm:"not null;index" json:"created_at"`
}

func (StockMovement) TableName() string { return "stock_movements" }

// InvoiceItemConsumption records which lots an invoice item drew from. The
// unit_cost is snapshotted at sale time so historical COGS stays stable even
// if a lot's cost is later corrected upstream.
type InvoiceItemConsumption struct {
	ID            uint64  `gorm:"primaryKey" json:"id"`
	InvoiceItemID uint64  `gorm:"not null;index;constraint:OnDelete:CASCADE" json:"invoice_item_id"`
	LotID         uint64  `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"lot_id"`
	Qty           int     `gorm:"not null" json:"qty"`
	UnitCost      float64 `gorm:"not null" json:"unit_cost"`
}

func (InvoiceItemConsumption) TableName() string { return "invoice_item_consumptions" }

// StockAdjustment is a manual correction to inventory: damage, theft, expiry
// write-off, or a generic correction. Posting an adjustment writes a matching
// StockMovement row in the same transaction (reference_type='adjustment').
//
// A positive QtyDelta creates a Lot with Source=LotSourceAdjustment;
// a negative QtyDelta consumes from a specific Lot (LotID) or FIFO if null.
type StockAdjustment struct {
	ID          uint64           `gorm:"primaryKey" json:"id"`
	Code        string           `gorm:"size:32;uniqueIndex;not null" json:"code"`
	ProductID   uint64           `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"product_id"`
	LotID       sql.NullInt64    `gorm:"index;column:lot_id" json:"lot_id"`
	QtyDelta    int              `gorm:"not null" json:"qty_delta"`
	Reason      AdjustmentReason `gorm:"size:16;not null" json:"reason"`
	Notes       string           `gorm:"type:text" json:"notes"`
	CreatedByID sql.NullInt64    `gorm:"column:created_by" json:"created_by"`
	CreatedAt   time.Time        `gorm:"not null;index" json:"created_at"`

	Product *Product `gorm:"foreignKey:ProductID;references:ID" json:"product,omitempty"`
}

func (StockAdjustment) TableName() string { return "stock_adjustments" }
