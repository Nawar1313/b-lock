package handlers

import (
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SuppliersHandler struct{ DB *gorm.DB }

func (h *SuppliersHandler) List(c *fiber.Ctx) error {
	q := h.DB.Model(&models.Supplier{})
	if c.Query("active") == "1" {
		q = q.Where("is_active = ?", true)
	}
	if s := c.Query("search"); s != "" {
		like := "%" + s + "%"
		q = q.Where("name LIKE ? OR contact_name LIKE ?", like, like)
	}
	ss := []models.Supplier{}
	if err := q.Order("name").Find(&ss).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(ss)
}

func (h *SuppliersHandler) Get(c *fiber.Ctx) error {
	var s models.Supplier
	if err := h.DB.First(&s, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	return c.JSON(s)
}

func (h *SuppliersHandler) Create(c *fiber.Ctx) error {
	var s models.Supplier
	if err := c.BodyParser(&s); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if s.Name == "" {
		return c.Status(400).JSON(fiber.Map{"error": "name required"})
	}
	if !s.IsActive {
		s.IsActive = true
	}
	if err := h.DB.Create(&s).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(201).JSON(s)
}

func (h *SuppliersHandler) Update(c *fiber.Ctx) error {
	var existing models.Supplier
	if err := h.DB.First(&existing, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	var p models.Supplier
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	p.ID = existing.ID
	p.CreatedAt = existing.CreatedAt
	if err := h.DB.Save(&p).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(p)
}

func (h *SuppliersHandler) Delete(c *fiber.Ctx) error {
	// Soft-delete pattern: flip is_active rather than removing the row, since
	// shipments and lots reference supplier_id and we don't want orphans.
	if err := h.DB.Model(&models.Supplier{}).
		Where("id = ?", c.Params("id")).
		Update("is_active", false).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.SendStatus(204)
}
