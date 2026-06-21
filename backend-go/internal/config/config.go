package config

import (
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port             string
	DBPath           string
	JWTSecret        string
	JWTTTLMinutes    int
	JWTRefreshTTLHrs int
	CORSOrigins      []string
}

func Load() *Config {
	// Walk up from cwd until we find a .env (the repo root). This makes
	// `go run`, `go test`, and `./server.exe` all resolve the same paths
	// regardless of where they're launched from.
	repoRoot := findRepoRoot()
	if repoRoot != "" {
		_ = godotenv.Load(filepath.Join(repoRoot, ".env"))
	}

	dbPath := env("DATABASE_PATH", "db/block.db")
	if !filepath.IsAbs(dbPath) {
		base := repoRoot
		if base == "" {
			base, _ = os.Getwd()
		}
		dbPath = filepath.Join(base, dbPath)
	}
	if abs, err := filepath.Abs(dbPath); err == nil {
		dbPath = abs
	}

	return &Config{
		Port:             env("GO_PORT", "8080"),
		DBPath:           dbPath,
		JWTSecret:        env("JWT_SECRET", "dev-secret-change-me"),
		JWTTTLMinutes:    envInt("JWT_TTL_MINUTES", 60),
		JWTRefreshTTLHrs: envInt("JWT_REFRESH_TTL_HOURS", 168),
		CORSOrigins:      strings.Split(env("CORS_ORIGINS", "http://localhost:5173"), ","),
	}
}

// findRepoRoot returns the nearest ancestor (or cwd) containing a .env file,
// or "" if none is found within 6 levels.
func findRepoRoot() string {
	cwd, err := os.Getwd()
	if err != nil {
		return ""
	}
	dir := cwd
	for i := 0; i < 6; i++ {
		if _, err := os.Stat(filepath.Join(dir, ".env")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	log.Println("config: no .env found above cwd; using defaults")
	return ""
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func envInt(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}
