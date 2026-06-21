# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Block** — a self-contained Arabic-language grocery-store management app (RTL UI). Runs fully offline: no Docker, no external DB server, no remote LLM. Three processes talk to one shared SQLite file plus a local Ollama instance.

## Commands (Windows / PowerShell)

| Command | Purpose |
|---|---|
| `.\scripts\setup.ps1` | First-time setup: creates `.env` with random `JWT_SECRET`, pulls Ollama model, installs frontend/Go/Python deps |
| `.\scripts\dev.ps1` | Spawns 3 PowerShell windows: Vite (5173), Go API (8080), Uvicorn (8001) |
| `.\scripts\db-reset.ps1` | Deletes `db/block.db` + WAL/SHM siblings. Next Go boot recreates schema and reseeds demo data |
| `.\scripts\ollama-check.ps1` | Verifies Ollama is up and `gemma3:4b` is pulled |

Per-service commands when running ad-hoc:

- Frontend: `cd frontend; npm run dev` · build: `npm run build` · lint: `npm run lint`
- Go API: `cd backend-go; go run ./cmd/server` · build: `go build ./cmd/server` · tidy: `go mod tidy`
- Python AI: `cd backend-py; .\.venv\Scripts\Activate.ps1; uvicorn app.main:app --reload --port 8001`

Default seeded logins (password `admin123` for all): `admin` (full), `manager` (products/invoices), `cashier` (invoice create only).

There is **no test suite** in this repo yet — don't fabricate a `go test` / `pytest` / `vitest` invocation.

## Architecture — the big picture

Three processes, one SQLite file, one local LLM:

```
frontend (Vite :5173)
   │  HTTP /api/*    →  Go API (:8080)  ─┐
   │  WS    /ws      →  Go API           │  reads + writes
   │  HTTP /ai/*     →  Python AI (:8001)│
                                          ▼
                                    db/block.db  (SQLite WAL)
                                          ▲
                                          │  reads only
                                  Python tools  →  Ollama (:11434, gemma3:4b)
```

**Critical concurrency invariant:** Go is the *only writer*; Python connects to the same file with `sqlite+aiosqlite` but issues read-only SELECTs from agent tools and only inserts/updates `insight_reports` from the scheduler. SQLite runs in WAL mode (set by Go in [backend-go/internal/db/db.go](backend-go/internal/db/db.go)). Go uses `MaxOpenConns(1)` because SQLite is single-writer. Don't add Python code paths that mutate domain tables (products, invoices, lots, etc.) — route writes through the Go API instead.

**Config is shared.** A single `.env` at the repo root is loaded by both Go (`internal/config/config.go` walks up to find it) and Python (`backend-py/app/config.py` does the same). `DATABASE_PATH` is resolved against the repo root so both processes hit the same file regardless of cwd.

**Vite dev proxy** ([frontend/vite.config.ts](frontend/vite.config.ts)) maps `/api`, `/ws`, `/ai` to the backends, so in dev you can also use relative URLs (the `VITE_*` env vars override this).

### Go backend (Fiber + GORM)

Entry: [backend-go/cmd/server/main.go](backend-go/cmd/server/main.go). On boot it `Open`s SQLite → `Migrate` (AutoMigrate on all models, plus a one-off backfill that synthesizes lots for products with existing stock but no lot rows) → `Seed` (only if `users` is empty) → wires routes → starts the WebSocket hub + `StartTicker`.

All models live in one file: [backend-go/internal/models/models.go](backend-go/internal/models/models.go). It's deliberately MySQL-agnostic (TEXT for enums/JSON) so AutoMigrate produces a portable schema. The Product `BeforeSave` hook recomputes `status` from `quantity` vs `min_qty` — replaces what was a MySQL trigger.

**Inventory model is FIFO lot-based, not a single quantity column.** Read carefully before touching anything stock-related:

- A `Shipment` (with a `Supplier`) contains `ShipmentItem`s, each of which becomes exactly one `Lot` row.
- Sales (`Invoice` → `InvoiceItem`) consume `Lot`s in FIFO order (expiration ASC NULLS LAST, then received_at ASC). [backend-go/internal/services/lot_allocator.go](backend-go/internal/services/lot_allocator.go) is the single source of truth: `AllocateFIFO` picks lots, `ConsumeAllocations` decrements `remaining_qty` and writes `StockMovement` audit rows. Per-allocation unit costs are snapshotted into `InvoiceItemConsumption` so historical COGS stays stable.
- `Product.Quantity` is a **denormalized cache** of `SUM(lots.remaining_qty)`. After any movement, call `SyncProductQuantity` — never write directly to `Product.Quantity`.
- All sale/adjustment/intake mutations run inside a single `db.Transaction` so a stock shortage aborts the invoice before any rows are written.

**Auth.** JWT (access + refresh) in `internal/auth/`. `MinRole(role)` is a Fiber middleware checking ranked roles (admin > manager > cashier > viewer). Endpoints are grouped under `api := app.Group("/api/v1", jwt.Required(), middleware.Audit(...))`. The `Audit` middleware records every non-GET, non-4xx/5xx request to `audit_log` with the request body (truncated to 4KB).

**Real-time.** `ws.Hub` is a token-authed WebSocket fan-out (auth via `?token=…`). [backend-go/internal/services/ticker.go](backend-go/internal/services/ticker.go) runs every 3s: broadcasts a `ticker.update` (today's revenue, low-stock count, last invoice, top product) and emits `insight.new` for any `InsightReport` row Python marked `status='ready'` with `broadcasted=false`, then flips the flag (mark-before-send to avoid duplicates).

### Python AI service (FastAPI + Ollama)

Entry: [backend-py/app/main.py](backend-py/app/main.py). On lifespan startup it boots the scheduler. Two responsibilities:

1. **Chat agent** (`POST /ai/chat`, SSE stream). [backend-py/app/agent/runner.py](backend-py/app/agent/runner.py) implements a tool-calling loop: prompt the model, parse `<tool>{"name":..., "args":...}</tool>` tags, run the matching Python function from [backend-py/app/agent/tools.py](backend-py/app/agent/tools.py), feed the result back, max 4 hops. Tools query SQLite directly (read-only) for fresh numbers — no auth dance, no network hop. Yields `{delta|tool|final|error}` events; the route serializes them as SSE. Errors are translated to Arabic.
2. **Insight scheduler** ([backend-py/app/scheduler/__init__.py](backend-py/app/scheduler/__init__.py)). APScheduler cron triggers `_enqueue` rows into `insight_reports` with `status='pending'`. A separate worker loop (`process_pending` in `scheduler/runner.py`) drains pending rows, runs the matching job in `jobs.py`, fills in `summary` + `body_json`, sets `status='ready'`. Go's ticker then picks them up and broadcasts via WebSocket. Manual regeneration is the same flow: `POST /api/v1/insights/{kind}/regenerate` writes a pending row.

`backend-py/app/db.py` uses `sqlite+aiosqlite` against the same file. **Do not add writes here** beyond `chat_sessions` / `chat_messages` / `insight_reports`.

### Frontend (React + Vite + Tailwind, RTL)

Entry: [frontend/src/App.tsx](frontend/src/App.tsx). React Router with a top-level `<RequireAuth>` and an `<AnimatedRoutes>` wrapper that does direction-aware page transitions (forward/back is computed by `useNavDirection`, and RTL flips the X offset). Pages live in [frontend/src/pages](frontend/src/pages); the persistent shell adds `Sidebar`, `TopBar`, `DailyGoalBar`, `AIChat`, `FAB`, `CommandPalette`, `SpotlightTour`.

- API client: [frontend/src/api/client.ts](frontend/src/api/client.ts) — axios with bearer-token injection and a single-flight refresh queue (concurrent 401s wait for one `/auth/refresh`, then replay).
- WebSocket: [frontend/src/hooks/useWebSocket.ts](frontend/src/hooks/useWebSocket.ts) — connects on login, exponential backoff reconnect, routes `ticker.update` / `sale.created` into `useLiveStore`.
- State: Zustand stores under `src/store/` (`auth`, `live`, `toast`, `ui`). Server state is React Query.
- Path alias `@/*` → `src/*` (configured in `vite.config.ts` and `tsconfig.json`).

The reference visual design is `design/Block Dashboard.html` (static HTML mockup). Treat it as the canonical look.

## Conventions worth knowing

- **All user-facing text is Arabic.** Tailwind classes are written for RTL. When you add a string the user will see, write it in Arabic; check existing pages for tone.
- **No CGO.** Go uses `glebarez/sqlite` (pure-Go modernc.org/sqlite under the hood) so no GCC is required on Windows.
- **The Go binary `backend-go/server.exe` is gitignored** but may exist locally. Don't commit it.
- **Demo data is generated on empty DB only.** If you change seed data in `internal/db/migrate.go`, run `.\scripts\db-reset.ps1` to see it.
- The Python service expects `OLLAMA_MODEL=qwen2.5:3b` (from `.env.example`). `.env` is the source of truth. Qwen2.5 was picked over Gemma3:4b for lower RAM (~2GB vs ~3.3GB) and stricter structured-output discipline — the agent parses `<tool>{...}</tool>` tags from raw text, so tool-call reliability matters more than raw capability.
