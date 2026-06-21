package handlers

import (
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type ProductsHandler struct{ DB *gorm.DB }

func (h *ProductsHandler) List(c *fiber.Ctx) error {
	q := h.DB.Model(&models.Product{})
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}
	if cat := c.Query("category"); cat != "" {
		q = q.Where("category = ?", cat)
	}
	if s := c.Query("search"); s != "" {
		like := "%" + s + "%"
		q = q.Where("name LIKE ? OR sku LIKE ?", like, like)
	}
	var ps []models.Product
	if err := q.Order("id").Find(&ps).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(ps)
}

func (h *ProductsHandler) Get(c *fiber.Ctx) error {
	var p models.Product
	if err := h.DB.First(&p, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	return c.JSON(p)
}

type productPayload struct {
	SKU      string  `json:"sku"`
	Name     string  `json:"name"`
	Category string  `json:"category"`
	Quantity int     `json:"quantity"`
	MinQty   int     `json:"min_qty"`
	Price    float64 `json:"price"`
	Supplier string  `json:"supplier"`
}

func (h *ProductsHandler) Create(c *fiber.Ctx) error {
	var p productPayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	rec := models.Product{
		SKU: p.SKU, Name: p.Name, Category: p.Category,
		Quantity: p.Quantity, MinQty: p.MinQty, Price: p.Price, Supplier: p.Supplier,
	}
	if err := h.DB.Create(&rec).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	h.DB.First(&rec, rec.ID) // re-read so trigger-computed status is returned
	return c.Status(201).JSON(rec)
}

func (h *ProductsHandler) Update(c *fiber.Ctx) error {
	var rec models.Product
	if err := h.DB.First(&rec, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	var p productPayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if p.Name != "" { rec.Name = p.Name }
	if p.Category != "" { rec.Category = p.Category }
	if p.Supplier != "" { rec.Supplier = p.Supplier }
	rec.Quantity = p.Quantity
	rec.MinQty = p.MinQty
	rec.Price = p.Price
	h.DB.Save(&rec)
	h.DB.First(&rec, rec.ID)
	return c.JSON(rec)
}

func (h *ProductsHandler) Delete(c *fiber.Ctx) error {
	if err := h.DB.Delete(&models.Product{}, c.Params("id")).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.SendStatus(204)
}

func (h *ProductsHandler) Categories(c *fiber.Ctx) error {
	var cats []string
	h.DB.Model(&models.Product{}).Distinct("category").Pluck("category", &cats)
	return c.JSON(cats)
}
