package handlers

import (
	"database/sql"
	"fmt"
	"time"

	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/models"
	"github.com/blockstore/api/internal/services"
	"github.com/blockstore/api/internal/ws"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type AdjustmentsHandler struct {
	DB  *gorm.DB
	Hub *ws.Hub
}

type adjustmentPayload struct {
	ProductID uint64 `json:"product_id"`
	LotID     uint64 `json:"lot_id"`    // 0 = let FIFO pick (negative deltas only)
	QtyDelta  int    `json:"qty_delta"` // signed; +N adds, -N removes
	Reason    string `json:"reason"`    // see validAdjustmentReason
	Notes     string `json:"notes"`
}

// validAdjustmentReason guards the user-supplied reason string against the
// AdjustmentReason enum. Returns the typed value and ok=false on mismatch.
func validAdjustmentReason(s string) (models.AdjustmentReason, bool) {
	switch models.AdjustmentReason(s) {
	case models.AdjustmentReasonDamaged,
		models.AdjustmentReasonExpired,
		models.AdjustmentReasonTheft,
		models.AdjustmentReasonCorrection,
		models.AdjustmentReasonReturn,
		models.AdjustmentReasonOther:
		return models.AdjustmentReason(s), true
	}
	return "", false
}

// Create posts a manual stock correction. The transaction:
//   1. inserts a StockAdjustment row (so reports can group by reason)
//   2. for a negative delta, consumes via the FIFO allocator (or a specific
//      lot) — each consumption emits a StockMovement with reference_id
//      pointing back at the adjustment
//   3. for a positive delta, requires lot_id so cost is known, bumps
//      remaining_qty, and emits a single StockMovement
//   4. syncs Product.Quantity at the end
func (h *AdjustmentsHandler) Create(c *fiber.Ctx) error {
	var p adjustmentPayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if p.ProductID == 0 || p.QtyDelta == 0 || p.Reason == "" {
		return c.Status(400).JSON(fiber.Map{"error": "product_id, qty_delta, reason required"})
	}
	reason, ok := validAdjustmentReason(p.Reason)
	if !ok {
		return c.Status(400).JSON(fiber.Map{"error": "invalid reason"})
	}
	cl := auth.GetClaims(c)
	userID := sql.NullInt64{Int64: int64(cl.UserID), Valid: true}

	var adjID uint64

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		adj := models.StockAdjustment{
			Code:        fmt.Sprintf("ADJ-%d", time.Now().UnixNano()),
			ProductID:   p.ProductID,
			QtyDelta:    p.QtyDelta,
			Reason:      reason,
			Notes:       p.Notes,
			CreatedByID: userID,
			CreatedAt:   time.Now(),
		}
		if p.LotID != 0 {
			adj.LotID = sql.NullInt64{Int64: int64(p.LotID), Valid: true}
		}
		if err := tx.Create(&adj).Error; err != nil {
			return err
		}
		adjID = adj.ID

		if p.QtyDelta < 0 {
			abs := -p.QtyDelta
			var allocs []services.Allocation
			if p.LotID == 0 {
				a, err := services.AllocateFIFO(tx, p.ProductID, abs)
				if err != nil {
					return err
				}
				allocs = a
			} else {
				var lot models.Lot
				if err := tx.First(&lot, p.LotID).Error; err != nil {
					return fmt.Errorf("lot %d not found", p.LotID)
				}
				if lot.RemainingQty < abs {
					return fmt.Errorf("lot %d has %d, requested %d", lot.ID, lot.RemainingQty, abs)
				}
				allocs = []services.Allocation{{LotID: lot.ID, Qty: abs, UnitCost: lot.UnitCost}}
			}
			if err := services.ConsumeAllocations(
				tx, p.ProductID, allocs,
				models.MovementReasonAdjustment, models.MovementRefAdjustment, adj.ID,
				userID, p.Notes,
			); err != nil {
				return err
			}
		} else {
			// Positive delta: requires an existing lot to attach to (cost known).
			if p.LotID == 0 {
				return fmt.Errorf("positive adjustments require lot_id (so cost is known)")
			}
			if err := tx.Model(&models.Lot{}).
				Where("id = ?", p.LotID).
				Update("remaining_qty", gorm.Expr("remaining_qty + ?", p.QtyDelta)).Error; err != nil {
				return err
			}
			mv := models.StockMovement{
				ProductID:     p.ProductID,
				LotID:         sql.NullInt64{Int64: int64(p.LotID), Valid: true},
				QtyDelta:      p.QtyDelta,
				Reason:        models.MovementReasonAdjustment,
				ReferenceType: models.MovementRefAdjustment,
				ReferenceID:   adj.ID,
				UserID:        userID,
				Notes:         p.Notes,
				CreatedAt:     time.Now(),
			}
			if err := tx.Create(&mv).Error; err != nil {
				return err
			}
		}
		return services.SyncProductQuantity(tx, p.ProductID)
	})

	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}
	if h.Hub != nil {
		h.Hub.Broadcast(ws.Event{Type: "inventory.adjusted", Payload: fiber.Map{
			"adjustment_id": adjID,
			"product_id":    p.ProductID,
			"qty_delta":     p.QtyDelta,
			"reason":        p.Reason,
		}})
	}
	return c.Status(201).JSON(fiber.Map{"id": adjID})
}
