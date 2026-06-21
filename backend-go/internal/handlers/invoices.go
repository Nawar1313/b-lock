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

type InvoicesHandler struct {
	DB  *gorm.DB
	Hub *ws.Hub
}

func (h *InvoicesHandler) List(c *fiber.Ctx) error {
	q := h.DB.Model(&models.Invoice{})
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}
	if from := c.Query("from"); from != "" {
		q = q.Where("issued_at >= ?", from)
	}
	if to := c.Query("to"); to != "" {
		q = q.Where("issued_at <= ?", to)
	}
	var inv []models.Invoice
	if err := q.Order("issued_at DESC").Find(&inv).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(inv)
}

func (h *InvoicesHandler) Get(c *fiber.Ctx) error {
	var inv models.Invoice
	if err := h.DB.
		Preload("Items.Product").
		Preload("Payments").
		First(&inv, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	return c.JSON(inv)
}

type invoiceItemPayload struct {
	ProductID    uint64  `json:"product_id"`
	Qty          int     `json:"qty"`
	LineDiscount float64 `json:"line_discount"`
}

type invoiceCreatePayload struct {
	CustomerName string               `json:"customer_name"`
	Items        []invoiceItemPayload `json:"items"`
	Discount     float64              `json:"discount"`
	DueAt        *time.Time           `json:"due_at"`
	Notes        string               `json:"notes"`
}

// Create creates an invoice + items in a single transaction. For each line,
// it allocates from lots in FIFO order (oldest expiration first), records
// each consumption, decrements lot.remaining_qty, and emits stock movements.
// Per-invoice COGS and gross profit are computed from the snapshotted
// lot costs so historical margin is stable.
//
// The created invoice starts in InvoiceStatusPosted with payment_status
// implicit — the caller must POST /payments separately to settle it.
func (h *InvoicesHandler) Create(c *fiber.Ctx) error {
	var p invoiceCreatePayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if len(p.Items) == 0 {
		return c.Status(400).JSON(fiber.Map{"error": "items required"})
	}
	cl := auth.GetClaims(c)
	userID := sql.NullInt64{Int64: int64(cl.UserID), Valid: true}

	var created models.Invoice
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		productIDs := make([]uint64, len(p.Items))
		for i, it := range p.Items {
			productIDs[i] = it.ProductID
		}
		var prods []models.Product
		if err := tx.Where("id IN ?", productIDs).Find(&prods).Error; err != nil {
			return err
		}
		byID := map[uint64]*models.Product{}
		for i := range prods {
			byID[prods[i].ID] = &prods[i]
		}

		// Pre-allocate FIFO so we can fail fast on stock shortage *before*
		// writing the invoice header.
		allocsByIdx := make(map[int][]services.Allocation, len(p.Items))
		var subtotal, cogs float64
		items := make([]models.InvoiceItem, 0, len(p.Items))
		for idx, it := range p.Items {
			pr, ok := byID[it.ProductID]
			if !ok {
				return fmt.Errorf("product %d not found", it.ProductID)
			}
			allocs, err := services.AllocateFIFO(tx, pr.ID, it.Qty)
			if err != nil {
				return fmt.Errorf("%s: %w", pr.Name, err)
			}
			allocsByIdx[idx] = allocs
			gross := float64(it.Qty) * pr.Price
			line := gross - it.LineDiscount
			if line < 0 {
				line = 0
			}
			items = append(items, models.InvoiceItem{
				ProductID:    pr.ID,
				Qty:          it.Qty,
				UnitPrice:    pr.Price,
				LineDiscount: it.LineDiscount,
				LineTotal:    line,
			})
			subtotal += line
			cogs += services.CostOf(allocs)
		}

		// Apply invoice-level discount on the subtotal before tax.
		discounted := subtotal - p.Discount
		if discounted < 0 {
			discounted = 0
		}

		// Tax rate from config (default 15%).
		taxRate := 15.0
		var cfg models.StoreConfig
		if err := tx.Where("`key` = ?", "tax_rate_percent").First(&cfg).Error; err == nil {
			fmt.Sscanf(cfg.Value, "%f", &taxRate)
		}
		tax := discounted * taxRate / 100
		total := discounted + tax
		grossProfit := discounted - cogs // tax is pass-through, not revenue

		code, err := nextInvoiceCode(tx)
		if err != nil {
			return err
		}
		created = models.Invoice{
			Code:         code,
			CustomerName: p.CustomerName,
			IssuedAt:     time.Now(),
			Subtotal:     round2(subtotal),
			TaxRate:      taxRate,
			Tax:          round2(tax),
			Discount:     round2(p.Discount),
			Total:        round2(total),
			COGS:         round2(cogs),
			GrossProfit:  round2(grossProfit),
			Status:       models.InvoiceStatusPosted,
			DueAt:        p.DueAt,
			CreatedByID:  userID,
			Notes:        p.Notes,
		}
		if err := tx.Create(&created).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].InvoiceID = created.ID
		}
		if err := tx.Create(&items).Error; err != nil {
			return err
		}

		// Persist consumption rows + decrement lot remaining + emit
		// stock_movements + sync product.quantity.
		touchedProducts := map[uint64]bool{}
		for idx, it := range items {
			allocs := allocsByIdx[idx]
			cons := make([]models.InvoiceItemConsumption, 0, len(allocs))
			for _, a := range allocs {
				cons = append(cons, models.InvoiceItemConsumption{
					InvoiceItemID: it.ID, LotID: a.LotID, Qty: a.Qty, UnitCost: a.UnitCost,
				})
			}
			if err := tx.Create(&cons).Error; err != nil {
				return err
			}
			if err := services.ConsumeAllocations(
				tx, it.ProductID, allocs,
				models.MovementReasonSale, models.MovementRefInvoice, created.ID,
				userID, "",
			); err != nil {
				return err
			}
			touchedProducts[it.ProductID] = true
		}
		for pid := range touchedProducts {
			if err := services.SyncProductQuantity(tx, pid); err != nil {
				return err
			}
		}

		return nil
	})

	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}

	// Reload with items + product names for the response.
	h.DB.Preload("Items.Product").Preload("Payments").First(&created, created.ID)

	if h.Hub != nil {
		h.Hub.Broadcast(ws.Event{Type: "sale.created", Payload: fiber.Map{
			"invoice_code": created.Code, "total": created.Total,
		}})
		go h.notifyLowStock()
	}
	return c.Status(201).JSON(created)
}

type invoiceStatusPayload struct {
	Status string `json:"status"`
}

// UpdateStatus lets a manager force the lifecycle state to draft / posted /
// voided. The payment-driven states (partial / paid / overdue) are owned by
// the payments handler and cannot be set directly here.
func (h *InvoicesHandler) UpdateStatus(c *fiber.Ctx) error {
	var p invoiceStatusPayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	switch models.InvoiceStatus(p.Status) {
	case models.InvoiceStatusDraft,
		models.InvoiceStatusPosted,
		models.InvoiceStatusVoided:
	default:
		return c.Status(400).JSON(fiber.Map{
			"error": "status must be one of: draft, posted, voided (paid/partial/overdue are derived from payments)",
		})
	}
	if err := h.DB.Model(&models.Invoice{}).Where("id = ?", c.Params("id")).
		Update("status", p.Status).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	if h.Hub != nil {
		h.Hub.Broadcast(ws.Event{
			Type:    "invoice.status_changed",
			Payload: fiber.Map{"id": c.Params("id"), "status": p.Status},
		})
	}
	return c.SendStatus(204)
}

// ─── helpers ────────────────────────────────────────────────────────────────

func round2(v float64) float64 { return float64(int(v*100+0.5)) / 100 }

// nextInvoiceCode returns the next sequential invoice code (#NNNN) by
// looking at the highest numeric code currently in the table — NOT the
// most recently inserted row, since seed data may have been loaded
// out of code order.
func nextInvoiceCode(tx *gorm.DB) (string, error) {
	type row struct{ Max int }
	var r row
	err := tx.Raw(`SELECT COALESCE(MAX(CAST(SUBSTR(code, 2) AS INTEGER)), 2041) AS max FROM invoices`).Scan(&r).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return "", err
	}
	return fmt.Sprintf("#%d", r.Max+1), nil
}

func (h *InvoicesHandler) notifyLowStock() {
	var lows []models.Product
	h.DB.Where("status IN ('low','out')").Find(&lows)
	if len(lows) == 0 {
		return
	}
	h.Hub.Broadcast(ws.Event{Type: "inventory.low_stock", Payload: fiber.Map{
		"count": len(lows),
	}})
}
