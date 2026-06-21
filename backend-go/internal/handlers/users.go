package handlers

import (
	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type UsersHandler struct{ DB *gorm.DB }

func (h *UsersHandler) List(c *fiber.Ctx) error {
	var us []models.User
	if err := h.DB.Order("id").Find(&us).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(us)
}

type userPayload struct {
	Username string      `json:"username"`
	Password string      `json:"password,omitempty"`
	FullName string      `json:"full_name"`
	Role     models.Role `json:"role"`
	IsActive *bool       `json:"is_active"`
}

func (h *UsersHandler) Create(c *fiber.Ctx) error {
	var p userPayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if p.Username == "" || p.Password == "" {
		return c.Status(400).JSON(fiber.Map{"error": "username and password required"})
	}
	hash, err := auth.HashPassword(p.Password)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	u := models.User{
		Username:     p.Username,
		PasswordHash: hash,
		FullName:     p.FullName,
		Role:         p.Role,
		IsActive:     true,
	}
	if p.IsActive != nil {
		u.IsActive = *p.IsActive
	}
	if err := h.DB.Create(&u).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(201).JSON(u)
}

func (h *UsersHandler) Update(c *fiber.Ctx) error {
	var u models.User
	if err := h.DB.First(&u, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	var p userPayload
	if err := c.BodyParser(&p); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	if p.FullName != "" {
		u.FullName = p.FullName
	}
	if p.Role != "" {
		u.Role = p.Role
	}
	if p.IsActive != nil {
		u.IsActive = *p.IsActive
	}
	if p.Password != "" {
		h, _ := auth.HashPassword(p.Password)
		u.PasswordHash = h
	}
	h.DB.Save(&u)
	return c.JSON(u)
}

func (h *UsersHandler) Delete(c *fiber.Ctx) error {
	if err := h.DB.Delete(&models.User{}, c.Params("id")).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.SendStatus(204)
}
