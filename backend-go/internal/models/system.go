package models

import (
	"database/sql"
	"time"
)

// Notification is a system-wide message broadcast to users matching
// TargetRole. Per-user read state lives in NotificationRead.
type Notification struct {
	ID         uint64            `gorm:"primaryKey" json:"id"`
	Type       NotificationType  `gorm:"size:32;not null;index" json:"type"`
	Title      string            `gorm:"size:255;not null" json:"title"`
	Message    string            `gorm:"type:text;not null" json:"message"`
	Level      NotificationLevel `gorm:"size:16;default:info;not null;index" json:"level"`
	TargetRole string            `gorm:"size:16;default:all;not null;index" json:"target_role"`
	LinkURL    string            `gorm:"size:255" json:"link_url"`
	CreatedAt  time.Time         `gorm:"not null;index" json:"created_at"`
}

func (Notification) TableName() string { return "notifications" }

// NotificationRead records that a specific user has seen a specific
// notification. Replaces the JSON-blob `read_by` column that lived on
// Notification in the v1 schema.
type NotificationRead struct {
	NotificationID uint64    `gorm:"primaryKey;index;constraint:OnDelete:CASCADE" json:"notification_id"`
	UserID         uint64    `gorm:"primaryKey;index;constraint:OnDelete:CASCADE" json:"user_id"`
	ReadAt         time.Time `gorm:"not null" json:"read_at"`
}

func (NotificationRead) TableName() string { return "notification_reads" }

// AuditLog records every non-GET request that modified data. Written by the
// middleware in internal/middleware/audit.go.
type AuditLog struct {
	ID         uint64        `gorm:"primaryKey" json:"id"`
	UserID     sql.NullInt64 `gorm:"index;column:user_id" json:"user_id"`
	Action     AuditAction   `gorm:"size:16;not null" json:"action"`
	Entity     string        `gorm:"size:64;not null;index" json:"entity"`
	EntityID   string        `gorm:"size:64" json:"entity_id"`
	BeforeJSON []byte        `gorm:"type:text;column:before_json" json:"before"`
	AfterJSON  []byte        `gorm:"type:text;column:after_json" json:"after"`
	IP         string        `gorm:"size:64" json:"ip"`
	UserAgent  string        `gorm:"size:255" json:"user_agent"`
	CreatedAt  time.Time     `gorm:"not null;index" json:"created_at"`
}

func (AuditLog) TableName() string { return "audit_log" }

// ChatSession is one conversation with the AI assistant. Title is generated
// from the first user message after the session ends (or on demand).
type ChatSession struct {
	ID           uint64     `gorm:"primaryKey" json:"id"`
	UserID       uint64     `gorm:"not null;index;constraint:OnDelete:CASCADE" json:"user_id"`
	Title        string     `gorm:"size:255" json:"title"`
	StartedAt    time.Time  `gorm:"not null" json:"started_at"`
	EndedAt      *time.Time `json:"ended_at"`
	MessageCount int        `gorm:"default:0;not null" json:"message_count"`

	Messages []ChatMessage `gorm:"foreignKey:SessionID;constraint:OnDelete:CASCADE" json:"messages,omitempty"`
}

func (ChatSession) TableName() string { return "chat_sessions" }

// ChatMessage is one turn in a ChatSession. tool_* columns are set only when
// Role==tool; tool_result is the captured stdout the tool returned.
type ChatMessage struct {
	ID         uint64    `gorm:"primaryKey" json:"id"`
	SessionID  uint64    `gorm:"not null;index;constraint:OnDelete:CASCADE" json:"session_id"`
	Role       ChatRole  `gorm:"size:16;not null" json:"role"`
	Content    string    `gorm:"type:text;not null" json:"content"`
	ToolName   string    `gorm:"size:64" json:"tool_name"`
	ToolArgs   string    `gorm:"type:text;column:tool_args" json:"tool_args"`
	ToolResult string    `gorm:"type:text;column:tool_result" json:"tool_result"`
	CreatedAt  time.Time `gorm:"not null;index" json:"created_at"`
}

func (ChatMessage) TableName() string { return "chat_messages" }

// InsightReport is an AI-generated summary written by the Python scheduler.
// The Go ticker scans for status='ready' && broadcasted=false rows and emits
// an `insight.new` WebSocket event, then flips broadcasted=true.
type InsightReport struct {
	ID           uint64        `gorm:"primaryKey" json:"id"`
	Kind         InsightKind   `gorm:"size:32;not null;index" json:"kind"`
	PeriodStart  time.Time     `gorm:"not null;index" json:"period_start"`
	PeriodEnd    time.Time     `gorm:"not null" json:"period_end"`
	Status       InsightStatus `gorm:"size:16;default:pending;not null;index" json:"status"`
	Summary      string        `gorm:"type:text" json:"summary"`
	BodyJSON     string        `gorm:"type:text;column:body_json" json:"body"`
	ErrorMessage string        `gorm:"type:text;column:error_message" json:"error_message,omitempty"`
	Broadcasted  bool          `gorm:"default:false;not null;index" json:"-"`
	CreatedAt    time.Time     `gorm:"not null;index" json:"created_at"`
}

func (InsightReport) TableName() string { return "insight_reports" }

// StoreConfig is a key/value table of editable application settings. The
// value_type column lets the API layer marshal Value back into the right
// shape (int, float, bool, json) instead of always returning a string.
type StoreConfig struct {
	Key       string          `gorm:"primaryKey;column:key;size:64" json:"key"`
	Value     string          `gorm:"type:text;not null" json:"value"`
	ValueType ConfigValueType `gorm:"size:8;default:string;not null;column:value_type" json:"value_type"`
	UpdatedBy sql.NullInt64   `gorm:"column:updated_by" json:"updated_by"`
	UpdatedAt time.Time       `gorm:"not null" json:"updated_at"`
}

func (StoreConfig) TableName() string { return "store_config" }
