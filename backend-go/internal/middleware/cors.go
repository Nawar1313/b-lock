package middleware

import (
	"strings"

	"github.com/gofiber/fiber/v2"
)

func CORS(allowed []string) fiber.Handler {
	allow := strings.Join(allowed, ",")
	return func(c *fiber.Ctx) error {
		origin := c.Get("Origin")
		if origin != "" {
			for _, a := range allowed {
				if strings.EqualFold(strings.TrimSpace(a), origin) {
					c.Set("Access-Control-Allow-Origin", origin)
					break
				}
			}
		} else {
			c.Set("Access-Control-Allow-Origin", allow)
		}
		c.Set("Vary", "Origin")
		c.Set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
		c.Set("Access-Control-Allow-Headers", "Authorization,Content-Type")
		c.Set("Access-Control-Allow-Credentials", "true")
		if c.Method() == "OPTIONS" {
			return c.SendStatus(204)
		}
		return c.Next()
	}
}
