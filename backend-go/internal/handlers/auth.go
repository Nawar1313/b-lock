package handlers

import (
	"strings"
	"time"

	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type AuthHandler struct {
	DB  *gorm.DB
	JWT *auth.JWTService
}

type loginReq struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func (h *AuthHandler) Login(c *fiber.Ctx) error {
	var req loginReq
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	req.Username = strings.TrimSpace(strings.ToLower(req.Username))

	var u models.User
	if err := h.DB.Where("username = ? AND is_active = 1", req.Username).First(&u).Error; err != nil {
		return c.Status(401).JSON(fiber.Map{"error": "invalid credentials"})
	}
	if !auth.VerifyPassword(u.PasswordHash, req.Password) {
		return c.Status(401).JSON(fiber.Map{"error": "invalid credentials"})
	}

	now := time.Now()
	h.DB.Model(&u).Update("last_login_at", &now)

	access, _ := h.JWT.Sign(&u, "access")
	refresh, _ := h.JWT.Sign(&u, "refresh")
	return c.JSON(fiber.Map{
		"access_token":  access,
		"refresh_token": refresh,
		"user":          u,
	})
}

type refreshReq struct {
	RefreshToken string `json:"refresh_token"`
}

func (h *AuthHandler) Refresh(c *fiber.Ctx) error {
	var req refreshReq
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
	}
	cl, err := h.JWT.Parse(req.RefreshToken)
	if err != nil || cl.Kind != "refresh" {
		return c.Status(401).JSON(fiber.Map{"error": "invalid refresh token"})
	}
	var u models.User
	if err := h.DB.First(&u, cl.UserID).Error; err != nil || !u.IsActive {
		return c.Status(401).JSON(fiber.Map{"error": "user no longer active"})
	}
	access, _ := h.JWT.Sign(&u, "access")
	return c.JSON(fiber.Map{"access_token": access})
}

func (h *AuthHandler) Me(c *fiber.Ctx) error {
	cl := auth.GetClaims(c)
	var u models.User
	if err := h.DB.First(&u, cl.UserID).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "user not found"})
	}
	return c.JSON(u)
}
