package handlers

import (
	"time"

	"github.com/blockstore/api/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SalesHandler struct{ DB *gorm.DB }

// Summary returns KPIs for the current period plus comparison to previous.
//   GET /sales/summary?period=day|week|month
func (h *SalesHandler) Summary(c *fiber.Ctx) error {
	period := c.Query("period", "day")
	now := time.Now()

	var from, prevFrom, prevTo time.Time
	switch period {
	case "week":
		from = now.AddDate(0, 0, -7)
		prevFrom = from.AddDate(0, 0, -7)
		prevTo = from
	case "month":
		from = now.AddDate(0, -1, 0)
		prevFrom = from.AddDate(0, -1, 0)
		prevTo = from
	default: // day
		from = now.AddDate(0, 0, -1)
		prevFrom = from.AddDate(0, 0, -1)
		prevTo = from
	}

	type agg struct {
		Revenue float64
		Orders  int
		Items   int
	}
	var cur, prev agg
	h.DB.Model(&models.SalesDaily{}).
		Select("COALESCE(SUM(revenue),0) as revenue, COALESCE(SUM(orders_count),0) as orders, COALESCE(SUM(items_sold),0) as items").
		Where("date >= ?", from).Scan(&cur)
	h.DB.Model(&models.SalesDaily{}).
		Select("COALESCE(SUM(revenue),0) as revenue, COALESCE(SUM(orders_count),0) as orders, COALESCE(SUM(items_sold),0) as items").
		Where("date >= ? AND date < ?", prevFrom, prevTo).Scan(&prev)

	var pendingCount int64
	h.DB.Model(&models.Invoice{}).Where("status = ?", "pending").Count(&pendingCount)

	var productCount int64
	h.DB.Model(&models.Product{}).Count(&productCount)

	// Last 7 days bar chart data (SQLite date arithmetic).
	type day struct {
		Date    time.Time `json:"date"`
		Revenue float64   `json:"revenue"`
		Prev    float64   `json:"prev"`
	}
	var days []day
	h.DB.Raw(`
		SELECT date, revenue,
		  COALESCE((SELECT revenue FROM sales_daily s2 WHERE s2.date = date(s.date, '-7 days')), 0) AS prev
		FROM sales_daily s
		WHERE date >= date('now', '-7 days')
		ORDER BY date`).Scan(&days)

	return c.JSON(fiber.Map{
		"period":        period,
		"revenue":       cur.Revenue,
		"orders":        cur.Orders,
		"items_sold":    cur.Items,
		"product_count": productCount,
		"pending_count": pendingCount,
		"prev_revenue":  prev.Revenue,
		"prev_orders":   prev.Orders,
		"weekly":        days,
	})
}

// Distribution returns sales-by-category percentages for the donut.
func (h *SalesHandler) Distribution(c *fiber.Ctx) error {
	type row struct {
		Category string  `json:"label"`
		Total    float64 `json:"value"`
	}
	var rows []row
	h.DB.Raw(`
		SELECT p.category AS category, COALESCE(SUM(ii.line_total),0) AS total
		FROM products p
		LEFT JOIN invoice_items ii ON ii.product_id = p.id
		LEFT JOIN invoices i ON i.id = ii.invoice_id AND i.status != 'cancelled'
		GROUP BY p.category
		ORDER BY total DESC`).Scan(&rows)
	return c.JSON(rows)
}

// Performance returns the latest product_performance rows joined with names.
func (h *SalesHandler) Performance(c *fiber.Ctx) error {
	type row struct {
		Name      string `json:"name"`
		UnitsSold int    `json:"sales"`
		Target    int    `json:"target"`
	}
	var rows []row
	h.DB.Raw(`
		SELECT p.name AS name, pp.units_sold AS units_sold, pp.target AS target
		FROM product_performance pp
		JOIN products p ON p.id = pp.product_id
		WHERE pp.date = (SELECT MAX(date) FROM product_performance)
		ORDER BY pp.units_sold DESC`).Scan(&rows)
	return c.JSON(rows)
}

// Monthly returns the last N months of revenue (in thousands).
func (h *SalesHandler) Monthly(c *fiber.Ctx) error {
	type row struct {
		Month   string  `json:"month"`
		Revenue float64 `json:"revenue"`
	}
	var rows []row
	h.DB.Raw(`
		SELECT strftime('%Y-%m', date) AS month,
		       SUM(revenue) AS revenue
		FROM sales_daily
		WHERE date >= date('now', '-7 months')
		GROUP BY month ORDER BY month`).Scan(&rows)
	return c.JSON(rows)
}
