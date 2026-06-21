package auth

import (
	"strings"

	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
)

const ctxClaims = "auth_claims"

// Required parses Bearer token, attaches *Claims to the context, or 401s.
func (s *JWTService) Required() fiber.Handler {
	return func(c *fiber.Ctx) error {
		h := c.Get("Authorization")
		if !strings.HasPrefix(h, "Bearer ") {
			return c.Status(401).JSON(fiber.Map{"error": "missing bearer token"})
		}
		claims, err := s.Parse(strings.TrimPrefix(h, "Bearer "))
		if err != nil || claims.Kind != "access" {
			return c.Status(401).JSON(fiber.Map{"error": "invalid token"})
		}
		c.Locals(ctxClaims, claims)
		return c.Next()
	}
}

func GetClaims(c *fiber.Ctx) *Claims {
	if v, ok := c.Locals(ctxClaims).(*Claims); ok {
		return v
	}
	return nil
}

// roleRank: higher number = more privileged.
func roleRank(r models.Role) int {
	switch r {
	case models.RoleAdmin:
		return 4
	case models.RoleManager:
		return 3
	case models.RoleCashier:
		return 2
	case models.RoleViewer:
		return 1
	}
	return 0
}

// MinRole accepts the lowest role allowed (e.g. MinRole(RoleManager) lets
// admin and manager through but blocks cashier and viewer).
func MinRole(min models.Role) fiber.Handler {
	threshold := roleRank(min)
	return func(c *fiber.Ctx) error {
		cl := GetClaims(c)
		if cl == nil || roleRank(cl.Role) < threshold {
			return c.Status(403).JSON(fiber.Map{"error": "insufficient role"})
		}
		return c.Next()
	}
}
