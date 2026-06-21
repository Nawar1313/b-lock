package handlers

import (
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type PromotionsHandler struct{ DB *gorm.DB }

func (h *PromotionsHandler) List(c *fiber.Ctx) error {
	var ps []models.Promotion
	q := h.DB.Order("id DESC")
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}
	if err := q.Find(&ps).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(ps)
}

func (h *PromotionsHandler) Create(c *fiber.Ctx) error {
	var p models.Promotion
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if p.Status == "" { p.Status = "draft" }
	if err := h.DB.Create(&p).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(201).JSON(p)
}

func (h *PromotionsHandler) Update(c *fiber.Ctx) error {
	var existing models.Promotion
	if err := h.DB.First(&existing, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	var p models.Promotion
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	p.ID = existing.ID
	h.DB.Save(&p)
	return c.JSON(p)
}

func (h *PromotionsHandler) Delete(c *fiber.Ctx) error {
	if err := h.DB.Delete(&models.Promotion{}, c.Params("id")).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.SendStatus(204)
}
