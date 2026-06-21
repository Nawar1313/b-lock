package handlers

import (
	"encoding/json"
	"strconv"

	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type NotificationsHandler struct{ DB *gorm.DB }

func (h *NotificationsHandler) List(c *fiber.Ctx) error {
	cl := auth.GetClaims(c)
	var ns []models.Notification
	h.DB.Where("target_role IN ('all', ?)", cl.Role).
		Order("created_at DESC").Limit(50).Find(&ns)

	type out struct {
		models.Notification
		Read bool `json:"read"`
	}
	res := make([]out, 0, len(ns))
	for _, n := range ns {
		read := false
		if len(n.ReadBy) > 0 {
			var ids []uint64
			if err := json.Unmarshal(n.ReadBy, &ids); err == nil {
				for _, id := range ids {
					if id == cl.UserID { read = true; break }
				}
			}
		}
		res = append(res, out{Notification: n, Read: read})
	}
	return c.JSON(res)
}

func (h *NotificationsHandler) MarkRead(c *fiber.Ctx) error {
	cl := auth.GetClaims(c)
	id, _ := strconv.ParseUint(c.Params("id"), 10, 64)
	var n models.Notification
	if err := h.DB.First(&n, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	var ids []uint64
	if len(n.ReadBy) > 0 {
		_ = json.Unmarshal(n.ReadBy, &ids)
	}
	for _, x := range ids {
		if x == cl.UserID { return c.SendStatus(204) }
	}
	ids = append(ids, cl.UserID)
	n.ReadBy, _ = json.Marshal(ids)
	h.DB.Save(&n)
	return c.SendStatus(204)
}
