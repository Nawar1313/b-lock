package handlers

import (
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type MovementsHandler struct{ DB *gorm.DB }

// ByProduct returns the full audit trail of stock changes for one product,
// most recent first. Useful for the inventory-page drawer.
func (h *MovementsHandler) ByProduct(c *fiber.Ctx) error {
	pid := c.Params("id")
	limit := 200
	if l := c.QueryInt("limit", 0); l > 0 && l <= 1000 {
		limit = l
	}
	ms := []models.StockMovement{}
	h.DB.Where("product_id = ?", pid).
		Order("created_at DESC").Limit(limit).Find(&ms)
	return c.JSON(ms)
}
