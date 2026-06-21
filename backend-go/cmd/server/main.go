package main

import (
	"log"

	"github.com/blockstore/api/internal/auth"
	"github.com/blockstore/api/internal/config"
	"github.com/blockstore/api/internal/db"
	"github.com/blockstore/api/internal/handlers"
	"github.com/blockstore/api/internal/middleware"
	"github.com/blockstore/api/internal/models"
	"github.com/blockstore/api/internal/services"
	"github.com/blockstore/api/internal/ws"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
)

func main() {
	cfg := config.Load()
	dbConn := db.Open(cfg.DBPath)
	db.Migrate(dbConn, cfg.DBPath)
	db.Seed(dbConn)
	log.Printf("sqlite: %s", cfg.DBPath)

	jwt := auth.NewJWT(cfg.JWTSecret, cfg.JWTTTLMinutes, cfg.JWTRefreshTTLHrs)
	hub := ws.NewHub()

	app := fiber.New(fiber.Config{
		AppName:      "block-api",
		ErrorHandler: errorHandler,
	})
	app.Use(recover.New())
	app.Use(logger.New(logger.Config{Format: "${time} ${method} ${path} → ${status} (${latency})\n"}))
	app.Use(middleware.CORS(cfg.CORSOrigins))

	// public
	app.Get("/health", func(c *fiber.Ctx) error {
		var n int64
		dbConn.Model(&models.User{}).Count(&n)
		return c.JSON(fiber.Map{"status": "ok", "users": n})
	})

	authH := &handlers.AuthHandler{DB: dbConn, JWT: jwt}
	app.Post("/api/v1/auth/login", authH.Login)
	app.Post("/api/v1/auth/refresh", authH.Refresh)

	// authenticated
	api := app.Group("/api/v1", jwt.Required(), middleware.Audit(dbConn))
	api.Get("/auth/me", authH.Me)

	// users (admin only)
	uH := &handlers.UsersHandler{DB: dbConn}
	users := api.Group("/users", auth.MinRole(models.RoleAdmin))
	users.Get("/", uH.List)
	users.Post("/", uH.Create)
	users.Patch("/:id", uH.Update)
	users.Delete("/:id", uH.Delete)

	// products
	pH := &handlers.ProductsHandler{DB: dbConn}
	api.Get("/products", pH.List)
	api.Get("/products/categories", pH.Categories)
	api.Get("/products/:id", pH.Get)
	api.Post("/products", auth.MinRole(models.RoleManager), pH.Create)
	api.Patch("/products/:id", auth.MinRole(models.RoleManager), pH.Update)
	api.Delete("/products/:id", auth.MinRole(models.RoleManager), pH.Delete)

	// invoices
	iH := &handlers.InvoicesHandler{DB: dbConn, Hub: hub}
	api.Get("/invoices", iH.List)
	api.Get("/invoices/:id", iH.Get)
	api.Post("/invoices", auth.MinRole(models.RoleCashier), iH.Create)
	api.Patch("/invoices/:id/status", auth.MinRole(models.RoleManager), iH.UpdateStatus)

	// suppliers (manager+ for write, all read)
	supH := &handlers.SuppliersHandler{DB: dbConn}
	api.Get("/suppliers", supH.List)
	api.Get("/suppliers/:id", supH.Get)
	api.Post("/suppliers", auth.MinRole(models.RoleManager), supH.Create)
	api.Patch("/suppliers/:id", auth.MinRole(models.RoleManager), supH.Update)
	api.Delete("/suppliers/:id", auth.MinRole(models.RoleManager), supH.Delete)

	// shipments (vendor intake — manager+ for write)
	shH := &handlers.ShipmentsHandler{DB: dbConn, Hub: hub}
	api.Get("/shipments", shH.List)
	api.Get("/shipments/:id", shH.Get)
	api.Post("/shipments", auth.MinRole(models.RoleManager), shH.Create)

	// lots (FIFO inventory units; read-only — writes happen via shipments/invoices)
	lH := &handlers.LotsHandler{DB: dbConn}
	api.Get("/lots/expiring", lH.Expiring)
	api.Get("/products/:id/lots", lH.ByProduct)

	// stock movements (audit trail per product)
	mH := &handlers.MovementsHandler{DB: dbConn}
	api.Get("/products/:id/movements", mH.ByProduct)

	// adjustments (manual stock corrections — manager+)
	adjH := &handlers.AdjustmentsHandler{DB: dbConn, Hub: hub}
	api.Post("/adjustments", auth.MinRole(models.RoleManager), adjH.Create)

	// finance reports (revenue / COGS / margin / vendor spend)
	finH := &handlers.FinanceHandler{DB: dbConn}
	api.Get("/finance/summary", finH.Summary)
	api.Get("/finance/vendor-spend", finH.VendorSpend)

	// AI insight reports (Python scheduler writes; Go ticker broadcasts)
	insH := &handlers.InsightsHandler{DB: dbConn}
	api.Get("/insights", insH.List)
	api.Get("/insights/:id", insH.Get)
	api.Post("/insights/:kind/regenerate", auth.MinRole(models.RoleManager), insH.Regenerate)

	// sales
	sH := &handlers.SalesHandler{DB: dbConn}
	api.Get("/sales/summary", sH.Summary)
	api.Get("/sales/distribution", sH.Distribution)
	api.Get("/sales/performance", sH.Performance)
	api.Get("/sales/monthly", sH.Monthly)

	// promotions
	prH := &handlers.PromotionsHandler{DB: dbConn}
	api.Get("/promotions", prH.List)
	api.Post("/promotions", auth.MinRole(models.RoleManager), prH.Create)
	api.Patch("/promotions/:id", auth.MinRole(models.RoleManager), prH.Update)
	api.Delete("/promotions/:id", auth.MinRole(models.RoleManager), prH.Delete)

	// settings
	stH := &handlers.SettingsHandler{DB: dbConn}
	api.Get("/settings", stH.GetAll)
	api.Patch("/settings", auth.MinRole(models.RoleAdmin), stH.Update)

	// notifications
	nH := &handlers.NotificationsHandler{DB: dbConn}
	api.Get("/notifications", nH.List)
	api.Patch("/notifications/:id/read", nH.MarkRead)

	// audit
	aH := &handlers.AuditHandler{DB: dbConn}
	api.Get("/audit", auth.MinRole(models.RoleAdmin), aH.List)

	// websocket — auth via ?token=...
	app.Use("/ws", func(c *fiber.Ctx) error {
		tok := c.Query("token")
		cl, err := jwt.Parse(tok)
		if err != nil || cl.Kind != "access" {
			return fiber.ErrUnauthorized
		}
		return ws.Upgrade(c)
	})
	app.Get("/ws", ws.Handle(hub))

	services.StartTicker(dbConn, hub)

	log.Printf("listening on :%s", cfg.Port)
	log.Fatal(app.Listen(":" + cfg.Port))
}

func errorHandler(c *fiber.Ctx, err error) error {
	code := fiber.StatusInternalServerError
	if e, ok := err.(*fiber.Error); ok {
		code = e.Code
	}
	return c.Status(code).JSON(fiber.Map{"error": err.Error()})
}
