package handlers

import (
	"strconv"

	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type LotsHandler struct{ DB *gorm.DB }

// Expiring returns lots with remaining_qty > 0 whose expiration_date falls
// within the next N days (?days=30 default). NULL expirations are excluded.
// "value_at_risk" = remaining_qty * unit_cost — what the business stands to
// write off if the lot expires unsold.
func (h *LotsHandler) Expiring(c *fiber.Ctx) error {
	days, _ := strconv.Atoi(c.Query("days", "30"))
	if days <= 0 {
		days = 30
	}
	type row struct {
		ID             uint64  `json:"id"`
		ProductID      uint64  `json:"product_id"`
		ProductName    string  `json:"product_name"`
		SKU            string  `json:"sku"`
		ExpirationDate string  `json:"expiration_date"`
		RemainingQty   int     `json:"remaining_qty"`
		UnitCost       float64 `json:"unit_cost"`
		ValueAtRisk    float64 `json:"value_at_risk"`
		DaysToExpire   int     `json:"days_to_expire"`
	}
	rows := []row{}
	h.DB.Raw(`
		SELECT l.id, l.product_id, p.name AS product_name, p.sku,
		       l.expiration_date, l.remaining_qty, l.unit_cost,
		       l.remaining_qty * l.unit_cost AS value_at_risk,
		       CAST(julianday(l.expiration_date) - julianday('now') AS INTEGER) AS days_to_expire
		FROM lots l
		JOIN products p ON p.id = l.product_id
		WHERE l.remaining_qty > 0
		  AND l.expiration_date IS NOT NULL
		  AND l.expiration_date <= datetime('now', ?)
		ORDER BY l.expiration_date ASC`,
		"+"+strconv.Itoa(days)+" days").Scan(&rows)
	return c.JSON(rows)
}

// ByProduct returns active lots (remaining_qty > 0) for a product, oldest
// expiration first — same order as the FIFO allocator picks them.
func (h *LotsHandler) ByProduct(c *fiber.Ctx) error {
	pid := c.Params("id")
	lots := []models.Lot{}
	h.DB.Where("product_id = ? AND remaining_qty > 0", pid).
		Order("expiration_date IS NULL ASC, expiration_date ASC, received_at ASC").
		Find(&lots)
	return c.JSON(lots)
}
