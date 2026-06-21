package handlers

import (
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type FinanceHandler struct{ DB *gorm.DB }

// Summary returns revenue, COGS, gross profit, and gross margin % for the
// requested period (day / week / month). Pulls from invoices (excluding
// cancelled). Useful for the financial-accountant view + the AI's
// gross_margin tool.
func (h *FinanceHandler) Summary(c *fiber.Ctx) error {
	period := c.Query("period", "month")
	now := time.Now()
	var from time.Time
	switch period {
	case "day":
		from = now.AddDate(0, 0, -1)
	case "week":
		from = now.AddDate(0, 0, -7)
	default:
		period = "month"
		from = now.AddDate(0, -1, 0)
	}

	type agg struct {
		Revenue     float64 `json:"revenue"`
		COGS        float64 `json:"cogs"`
		GrossProfit float64 `json:"gross_profit"`
		Tax         float64 `json:"tax"`
		Orders      int     `json:"orders"`
	}
	var a agg
	h.DB.Raw(`
		SELECT COALESCE(SUM(subtotal),0) AS revenue,
		       COALESCE(SUM(cogs),0) AS cogs,
		       COALESCE(SUM(gross_profit),0) AS gross_profit,
		       COALESCE(SUM(tax),0) AS tax,
		       COUNT(*) AS orders
		FROM invoices
		WHERE status != 'cancelled' AND issued_at >= ?`, from).Scan(&a)

	gm := 0.0
	if a.Revenue > 0 {
		gm = a.GrossProfit / a.Revenue * 100
	}
	return c.JSON(fiber.Map{
		"period":          period,
		"from":            from.Format(time.RFC3339),
		"revenue":         round2(a.Revenue),
		"cogs":            round2(a.COGS),
		"gross_profit":    round2(a.GrossProfit),
		"gross_margin_pct": round2(gm),
		"tax":             round2(a.Tax),
		"orders":          a.Orders,
	})
}

// VendorSpend returns money out per supplier for the period — what we paid
// for shipments. Used by the AI's vendor_spend tool and the finance page.
func (h *FinanceHandler) VendorSpend(c *fiber.Ctx) error {
	period := c.Query("period", "month")
	now := time.Now()
	var from time.Time
	switch period {
	case "day":
		from = now.AddDate(0, 0, -1)
	case "week":
		from = now.AddDate(0, 0, -7)
	default:
		period = "month"
		from = now.AddDate(0, -1, 0)
	}

	type row struct {
		SupplierID   uint64  `json:"supplier_id"`
		SupplierName string  `json:"supplier_name"`
		TotalCost    float64 `json:"total_cost"`
		Shipments    int     `json:"shipments"`
	}
	rows := []row{}
	h.DB.Raw(`
		SELECT s.id AS supplier_id, s.name AS supplier_name,
		       COALESCE(SUM(sh.total_cost),0) AS total_cost,
		       COUNT(sh.id) AS shipments
		FROM suppliers s
		LEFT JOIN shipments sh ON sh.supplier_id = s.id
		     AND sh.received_at >= ? AND sh.status != 'cancelled'
		GROUP BY s.id
		ORDER BY total_cost DESC`, from).Scan(&rows)

	return c.JSON(fiber.Map{
		"period":    period,
		"from":      from.Format(time.RFC3339),
		"suppliers": rows,
	})
}
