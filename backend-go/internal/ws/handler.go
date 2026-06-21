package ws

import (
	"github.com/gofiber/contrib/websocket"
	"github.com/gofiber/fiber/v2"
)

// Upgrade is the Fiber middleware that confirms the request is an upgrade.
func Upgrade(c *fiber.Ctx) error {
	if websocket.IsWebSocketUpgrade(c) {
		c.Locals("allowed", true)
		return c.Next()
	}
	return fiber.ErrUpgradeRequired
}

// Handle wraps the per-connection loop. Token is passed as ?token=... query
// since browsers can't send Authorization headers on WS upgrade.
func Handle(hub *Hub) fiber.Handler {
	return websocket.New(func(c *websocket.Conn) {
		hub.Add(c)
		defer func() {
			hub.Remove(c)
			_ = c.Close()
		}()
		// Drain reads so client pings/closes are processed.
		for {
			if _, _, err := c.ReadMessage(); err != nil {
				return
			}
		}
	})
}
