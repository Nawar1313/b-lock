package services

import (
	"time"

	"github.com/blockstore/api/internal/models"
	"github.com/blockstore/api/internal/ws"
	"gorm.io/gorm"
)

// StartTicker pushes a `ticker.update` event every 3s with the latest live
// metrics: current daily revenue, low-stock count, last invoice, top product.
// It also scans for new InsightReports the Python scheduler has marked
// `ready` but not yet broadcast, emits one `insight.new` event each, and
// flips the broadcasted flag.
func StartTicker(db *gorm.DB, hub *ws.Hub) {
	go func() {
		t := time.NewTicker(3 * time.Second)
		defer t.Stop()
		for range t.C {
			if hub.Count() == 0 {
				continue // nobody listening
			}
			payload := buildTickerPayload(db)
			hub.Broadcast(ws.Event{Type: "ticker.update", Payload: payload})
			broadcastNewInsights(db, hub)
		}
	}()
}

// broadcastNewInsights finds insight reports the scheduler finished but
// hasn't been pushed to clients yet. We mark each broadcasted *before*
// sending so a slow Hub doesn't cause repeats — at the cost of possibly
// dropping an event if the Hub call fails (acceptable; UI re-fetches on
// focus anyway).
func broadcastNewInsights(db *gorm.DB, hub *ws.Hub) {
	var rs []models.InsightReport
	db.Where("status = ? AND broadcasted = ?", "ready", false).
		Order("created_at ASC").Limit(10).Find(&rs)
	for _, r := range rs {
		db.Model(&models.InsightReport{}).Where("id = ?", r.ID).Update("broadcasted", true)
		hub.Broadcast(ws.Event{Type: "insight.new", Payload: map[string]any{
			"id":      r.ID,
			"kind":    r.Kind,
			"summary": r.Summary,
		}})
	}
}

func buildTickerPayload(db *gorm.DB) map[string]any {
	// Today's revenue is derived live from invoices instead of the old
	// sales_daily aggregation table. We sum posted/partial/paid invoices
	// issued today (excludes draft and voided).
	var todayRev float64
	db.Raw(`
		SELECT COALESCE(SUM(total), 0) FROM invoices
		WHERE date(issued_at) = date('now')
		  AND status NOT IN ('draft', 'voided')`).Scan(&todayRev)

	var lowCount int64
	db.Model(&models.Product{}).Where("status IN ('low','out')").Count(&lowCount)

	var lastInvoice models.Invoice
	db.Order("issued_at DESC").Limit(1).Find(&lastInvoice)

	type top struct {
		Name  string
		Total float64
	}
	var t top
	db.Raw(`
		SELECT p.name, COALESCE(SUM(ii.line_total),0) AS total
		FROM products p
		JOIN invoice_items ii ON ii.product_id = p.id
		JOIN invoices i ON i.id = ii.invoice_id AND i.created_at >= datetime('now', '-7 days')
		GROUP BY p.id ORDER BY total DESC LIMIT 1`).Scan(&t)

	return map[string]any{
		"today_revenue":   todayRev,
		"low_stock_count": lowCount,
		"last_invoice":    map[string]any{"code": lastInvoice.Code, "total": lastInvoice.Total},
		"top_product":     map[string]any{"name": t.Name, "total": t.Total},
		"now":             time.Now().Format(time.RFC3339),
	}
}
