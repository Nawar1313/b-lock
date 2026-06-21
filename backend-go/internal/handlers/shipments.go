package handlers

import (
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/models"
	"github.com/blockstore/api/internal/services"
	"github.com/blockstore/api/internal/ws"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type ShipmentsHandler struct {
	DB  *gorm.DB
	Hub *ws.Hub
}

func (h *ShipmentsHandler) List(c *fiber.Ctx) error {
	q := h.DB.Model(&models.Shipment{}).Preload("Supplier")
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}
	if sid := c.Query("supplier_id"); sid != "" {
		q = q.Where("supplier_id = ?", sid)
	}
	if from := c.Query("from"); from != "" {
		q = q.Where("received_at >= ?", from)
	}
	if to := c.Query("to"); to != "" {
		q = q.Where("received_at <= ?", to)
	}
	ss := []models.Shipment{}
	if err := q.Order("received_at DESC").Find(&ss).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(ss)
}

func (h *ShipmentsHandler) Get(c *fiber.Ctx) error {
	var s models.Shipment
	if err := h.DB.Preload("Supplier").Preload("Items.Product").
		First(&s, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	return c.JSON(s)
}

type shipmentItemPayload struct {
	ProductID      uint64     `json:"product_id"`
	Qty            int        `json:"qty"`
	UnitCost       float64    `json:"unit_cost"`
	ExpirationDate *time.Time `json:"expiration_date"`
	Weight         float64    `json:"weight"`
	Notes          string     `json:"notes"`
}

type shipmentCreatePayload struct {
	SupplierID uint64                `json:"supplier_id"`
	ReceivedAt *time.Time            `json:"received_at"`
	Notes      string                `json:"notes"`
	Items      []shipmentItemPayload `json:"items"`
}

// Create records a vendor shipment. Inside a single transaction it persists
// the Shipment header, one ShipmentItem per line, one Lot per ShipmentItem
// (so FIFO can find them later), and one StockMovement per line. Finally it
// syncs each touched Product.Quantity from the new lot sum so the
// denormalized cache stays consistent.
func (h *ShipmentsHandler) Create(c *fiber.Ctx) error {
	var p shipmentCreatePayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if p.SupplierID == 0 || len(p.Items) == 0 {
		return c.Status(400).JSON(fiber.Map{"error": "supplier_id and items required"})
	}
	for i, it := range p.Items {
		if it.ProductID == 0 || it.Qty <= 0 || it.UnitCost < 0 {
			return c.Status(400).JSON(fiber.Map{"error": fmt.Sprintf("item %d: product_id, qty>0, unit_cost>=0 required", i)})
		}
	}
	cl := auth.GetClaims(c)
	userID := sql.NullInt64{Int64: int64(cl.UserID), Valid: true}

	receivedAt := time.Now()
	if p.ReceivedAt != nil {
		receivedAt = *p.ReceivedAt
	}

	var created models.Shipment
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		// Validate supplier exists.
		var sup models.Supplier
		if err := tx.First(&sup, p.SupplierID).Error; err != nil {
			return fmt.Errorf("supplier %d not found", p.SupplierID)
		}

		// Validate all products exist (single round-trip).
		productIDs := make([]uint64, len(p.Items))
		for i, it := range p.Items {
			productIDs[i] = it.ProductID
		}
		var prods []models.Product
		if err := tx.Where("id IN ?", productIDs).Find(&prods).Error; err != nil {
			return err
		}
		if len(prods) != len(uniqueIDs(productIDs)) {
			return fmt.Errorf("one or more product IDs not found")
		}

		var totalCost float64
		for _, it := range p.Items {
			totalCost += float64(it.Qty) * it.UnitCost
		}

		code, err := nextShipmentCode(tx)
		if err != nil {
			return err
		}
		created = models.Shipment{
			Code:             code,
			SupplierID:       p.SupplierID,
			ReceivedAt:       receivedAt,
			ReceivedByUserID: userID,
			TotalCost:        round2(totalCost),
			Status:           "posted",
			Notes:            p.Notes,
		}
		if err := tx.Create(&created).Error; err != nil {
			return err
		}

		// Persist items + their lots + their movements.
		touched := map[uint64]bool{}
		for _, it := range p.Items {
			line := round2(float64(it.Qty) * it.UnitCost)
			si := models.ShipmentItem{
				ShipmentID:     created.ID,
				ProductID:      it.ProductID,
				Qty:            it.Qty,
				UnitCost:       it.UnitCost,
				LineTotal:      line,
				ExpirationDate: it.ExpirationDate,
				Weight:         it.Weight,
				Notes:          it.Notes,
			}
			if err := tx.Create(&si).Error; err != nil {
				return err
			}
			lot := models.Lot{
				ProductID:      it.ProductID,
				ShipmentItemID: si.ID,
				SupplierID:     p.SupplierID,
				ReceivedAt:     receivedAt,
				ExpirationDate: it.ExpirationDate,
				OriginalQty:    it.Qty,
				RemainingQty:   it.Qty,
				UnitCost:       it.UnitCost,
				CreatedAt:      time.Now(),
			}
			if err := tx.Create(&lot).Error; err != nil {
				return err
			}
			mv := models.StockMovement{
				ProductID:     it.ProductID,
				LotID:         sql.NullInt64{Int64: int64(lot.ID), Valid: true},
				QtyDelta:      it.Qty,
				Reason:        "received",
				ReferenceType: "shipment",
				ReferenceID:   created.ID,
				UserID:        userID,
				Notes:         it.Notes,
				CreatedAt:     time.Now(),
			}
			if err := tx.Create(&mv).Error; err != nil {
				return err
			}
			touched[it.ProductID] = true
		}
		for pid := range touched {
			if err := services.SyncProductQuantity(tx, pid); err != nil {
				return err
			}
		}
		return nil
	})

	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}

	h.DB.Preload("Supplier").Preload("Items.Product").First(&created, created.ID)

	if h.Hub != nil {
		h.Hub.Broadcast(ws.Event{Type: "shipment.received", Payload: fiber.Map{
			"shipment_code": created.Code,
			"total_cost":    created.TotalCost,
			"item_count":    len(created.Items),
		}})
	}
	return c.Status(201).JSON(created)
}

// nextShipmentCode returns the next sequential shipment code (SHP-NNNN).
func nextShipmentCode(tx *gorm.DB) (string, error) {
	type row struct{ Max int }
	var r row
	err := tx.Raw(`
		SELECT COALESCE(MAX(CAST(SUBSTR(code, 5) AS INTEGER)), 1000) AS max
		FROM shipments WHERE code LIKE 'SHP-%'`).Scan(&r).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return "", err
	}
	return fmt.Sprintf("SHP-%d", r.Max+1), nil
}

func uniqueIDs(in []uint64) []uint64 {
	seen := make(map[uint64]struct{}, len(in))
	out := make([]uint64, 0, len(in))
	for _, v := range in {
		if _, ok := seen[v]; ok {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
	}
	return out
}
