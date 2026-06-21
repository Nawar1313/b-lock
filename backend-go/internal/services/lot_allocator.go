package services

import (
	"database/sql"
	"fmt"
	"time"

	"github.com/blockstore/api/internal/models"
	"gorm.io/gorm"
)

// Allocation describes one slice taken from a single lot to satisfy a sale
// or adjustment. The caller persists these as InvoiceItemConsumption rows
// (for sales) or as bare StockMovements (for adjustments) and uses UnitCost
// to compute COGS.
type Allocation struct {
	LotID    uint64
	Qty      int
	UnitCost float64
}

// AllocateFIFO picks lots for a single product in expiration order
// (NULLs last, then by received_at) without yet writing to the DB. Call
// ConsumeAllocations afterwards inside the same transaction to persist the
// decrement and emit StockMovements.
//
// Returns ErrInsufficientStock if the available remaining quantity across
// all lots is less than `qty`.
func AllocateFIFO(tx *gorm.DB, productID uint64, qty int) ([]Allocation, error) {
	if qty <= 0 {
		return nil, fmt.Errorf("qty must be positive")
	}

	var lots []models.Lot
	err := tx.Where("product_id = ? AND remaining_qty > 0", productID).
		// SQLite sorts NULLs first by default; flip with `expiration_date IS NULL`
		// so dated lots ship before never-expires lots.
		Order("expiration_date IS NULL ASC, expiration_date ASC, received_at ASC, id ASC").
		Find(&lots).Error
	if err != nil {
		return nil, err
	}

	allocs := make([]Allocation, 0, len(lots))
	remaining := qty
	for _, lot := range lots {
		if remaining == 0 {
			break
		}
		take := lot.RemainingQty
		if take > remaining {
			take = remaining
		}
		allocs = append(allocs, Allocation{
			LotID: lot.ID, Qty: take, UnitCost: lot.UnitCost,
		})
		remaining -= take
	}

	if remaining > 0 {
		return nil, fmt.Errorf("insufficient stock for product %d (short %d)", productID, remaining)
	}
	return allocs, nil
}

// ConsumeAllocations decrements lot.remaining_qty for each allocation and
// appends a StockMovement row per consumption. It does NOT create
// InvoiceItemConsumption rows — that's the invoice handler's job, since it
// needs the InvoiceItemID, which only exists after the InvoiceItem is saved.
//
// reason / refType / refID identify what drove the consumption (e.g.
// MovementReasonSale/MovementRefInvoice/123 or
// MovementReasonAdjustment/MovementRefAdjustment/45).
func ConsumeAllocations(
	tx *gorm.DB,
	productID uint64,
	allocs []Allocation,
	reason models.MovementReason,
	refType models.MovementReferenceType,
	refID uint64,
	userID sql.NullInt64,
	notes string,
) error {
	now := time.Now()
	for _, a := range allocs {
		if err := tx.Model(&models.Lot{}).
			Where("id = ?", a.LotID).
			Update("remaining_qty", gorm.Expr("remaining_qty - ?", a.Qty)).Error; err != nil {
			return err
		}
		mv := models.StockMovement{
			ProductID:     productID,
			LotID:         sql.NullInt64{Int64: int64(a.LotID), Valid: true},
			QtyDelta:      -a.Qty,
			Reason:        reason,
			ReferenceType: refType,
			ReferenceID:   refID,
			UserID:        userID,
			Notes:         notes,
			CreatedAt:     now,
		}
		if err := tx.Create(&mv).Error; err != nil {
			return err
		}
	}
	return nil
}

// SyncProductQuantity recomputes Product.Quantity from the sum of remaining
// lot quantities. Called after any movement to keep the denormalized cache
// consistent. The Product BeforeUpdate hook re-derives Status from this.
func SyncProductQuantity(tx *gorm.DB, productID uint64) error {
	var total sql.NullInt64
	if err := tx.Model(&models.Lot{}).
		Where("product_id = ?", productID).
		Select("COALESCE(SUM(remaining_qty), 0)").
		Scan(&total).Error; err != nil {
		return err
	}
	qty := 0
	if total.Valid {
		qty = int(total.Int64)
	}
	// Use Updates (map) so the BeforeUpdate hook still fires to recompute status.
	var prod models.Product
	if err := tx.First(&prod, productID).Error; err != nil {
		return err
	}
	prod.Quantity = qty
	return tx.Save(&prod).Error
}

// CostOf returns the total cost (qty × unit_cost) across allocations.
func CostOf(allocs []Allocation) float64 {
	var c float64
	for _, a := range allocs {
		c += float64(a.Qty) * a.UnitCost
	}
	return c
}
