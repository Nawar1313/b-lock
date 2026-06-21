package handlers

import (
	"database/sql"

	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SettingsHandler struct{ DB *gorm.DB }

func (h *SettingsHandler) GetAll(c *fiber.Ctx) error {
	var rows []models.StoreConfig
	h.DB.Find(&rows)
	out := map[string]string{}
	for _, r := range rows {
		out[r.Key] = r.Value
	}
	return c.JSON(out)
}

func (h *SettingsHandler) Update(c *fiber.Ctx) error {
	var p map[string]string
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	cl := auth.GetClaims(c)
	uid := sql.NullInt64{}
	if cl != nil {
		uid = sql.NullInt64{Int64: int64(cl.UserID), Valid: true}
	}
	for k, v := range p {
		h.DB.Save(&models.StoreConfig{Key: k, Value: v, UpdatedBy: uid})
	}
	return c.SendStatus(204)
}

