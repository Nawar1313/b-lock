package handlers

import (
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type AuditHandler struct{ DB *gorm.DB }

func (h *AuditHandler) List(c *fiber.Ctx) error {
	q := h.DB.Model(&models.AuditLog{})
	if e := c.Query("entity"); e != "" {
		q = q.Where("entity = ?", e)
	}
	if uid := c.Query("user_id"); uid != "" {
		q = q.Where("user_id = ?", uid)
	}
	if from := c.Query("from"); from != "" {
		q = q.Where("created_at >= ?", from)
	}
	if to := c.Query("to"); to != "" {
		q = q.Where("created_at <= ?", to)
	}
	var rows []models.AuditLog
	q.Order("id DESC").Limit(500).Find(&rows)
	return c.JSON(rows)
}
