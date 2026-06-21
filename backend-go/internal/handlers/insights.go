package handlers

import (
	"time"

	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type InsightsHandler struct{ DB *gorm.DB }

// allowedKinds defines which report kinds the API will accept on regenerate.
// Keep this in sync with the Python scheduler's job names.
var allowedKinds = map[string]bool{
	"daily_close":     true,
	"weekly_sales":    true,
	"reorder":         true,
	"expiring_lots":   true,
	"slow_movers":     true,
	"vendor_spend":    true,
	"cash_flow":       true,
}

// List returns recent insight reports, newest first. Filterable by kind and
// status. The frontend feed page paginates with ?limit=...&offset=...
func (h *InsightsHandler) List(c *fiber.Ctx) error {
	q := h.DB.Model(&models.InsightReport{})
	if k := c.Query("kind"); k != "" {
		q = q.Where("kind = ?", k)
	}
	if s := c.Query("status"); s != "" {
		q = q.Where("status = ?", s)
	}
	limit := 50
	if v := c.QueryInt("limit", 0); v > 0 && v <= 200 {
		limit = v
	}
	offset := c.QueryInt("offset", 0)
	if offset < 0 {
		offset = 0
	}
	rs := []models.InsightReport{}
	if err := q.Order("created_at DESC").Limit(limit).Offset(offset).Find(&rs).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(rs)
}

func (h *InsightsHandler) Get(c *fiber.Ctx) error {
	var r models.InsightReport
	if err := h.DB.First(&r, c.Params("id")).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "not found"})
	}
	return c.JSON(r)
}

// Regenerate enqueues a new report by writing a `pending` row. The Python
// scheduler polls for pending rows of a known kind and fills them in.
// Decoupling Go (write-pending) from Python (do-the-work) means the two
// services don't need an HTTP contract between them.
func (h *InsightsHandler) Regenerate(c *fiber.Ctx) error {
	kind := c.Params("kind")
	if !allowedKinds[kind] {
		return c.Status(400).JSON(fiber.Map{"error": "unknown kind"})
	}
	now := time.Now()
	from, to := defaultPeriodFor(kind, now)

	r := models.InsightReport{
		Kind:        kind,
		PeriodStart: from,
		PeriodEnd:   to,
		Status:      "pending",
		CreatedAt:   now,
	}
	if err := h.DB.Create(&r).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(202).JSON(r)
}

// defaultPeriodFor maps a report kind to the date range it should cover when
// triggered ad-hoc. The scheduler uses different ranges for its periodic
// runs but this is the right "manual regenerate" default.
func defaultPeriodFor(kind string, now time.Time) (from, to time.Time) {
	switch kind {
	case "daily_close":
		y, m, d := now.Date()
		from = time.Date(y, m, d, 0, 0, 0, 0, now.Location())
		to = from.Add(24 * time.Hour)
	case "weekly_sales":
		from = now.AddDate(0, 0, -7)
		to = now
	case "expiring_lots":
		from = now
		to = now.AddDate(0, 0, 30)
	default:
		from = now.AddDate(0, -1, 0)
		to = now
	}
	return
}

