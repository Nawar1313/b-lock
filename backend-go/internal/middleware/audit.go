package middleware

import (
	"database/sql"
	"strings"

	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

// Audit records every write request after the handler runs successfully.
// Reads (GET) are skipped to keep the table small. Captures: who, what
// method, which entity (best-effort from path), the request body, and the
// response status. Body is the only audit-relevant payload we have access
// to without instrumenting every handler.
func Audit(db *gorm.DB) fiber.Handler {
	return func(c *fiber.Ctx) error {
		err := c.Next()

		method := c.Method()
		if method == fiber.MethodGet || method == fiber.MethodOptions {
			return err
		}
		if c.Response().StatusCode() >= 400 {
			return err
		}

		cl := auth.GetClaims(c)
		uid := sql.NullInt64{}
		if cl != nil {
			uid = sql.NullInt64{Int64: int64(cl.UserID), Valid: true}
		}

		entity, entityID := parseEntity(c.Path())
		body := c.Body()
		if len(body) > 4096 {
			body = body[:4096]
		}

		go db.Create(&models.AuditLog{
			UserID:    uid,
			Action:    methodToAction(method),
			Entity:    entity,
			EntityID:  entityID,
			AfterJSON: body,
			IP:        c.IP(),
			UserAgent: string(c.Request().Header.UserAgent()),
		})
		return err
	}
}

// methodToAction maps an HTTP verb onto an AuditAction. Login / logout /
// void are recorded explicitly by their handlers instead of inferred here.
func methodToAction(method string) models.AuditAction {
	switch method {
	case fiber.MethodPost:
		return models.AuditActionCreate
	case fiber.MethodPatch, fiber.MethodPut:
		return models.AuditActionUpdate
	case fiber.MethodDelete:
		return models.AuditActionDelete
	}
	return models.AuditActionUpdate
}

// parseEntity turns "/api/v1/products/42" into ("products", "42").
func parseEntity(path string) (entity, id string) {
	parts := strings.Split(strings.TrimPrefix(path, "/api/v1/"), "/")
	if len(parts) > 0 {
		entity = parts[0]
	}
	if len(parts) > 1 {
		id = parts[1]
	}
	return
}
