package models

import "time"

// User is an operator of the system. Roles are checked by the MinRole
// middleware against the rank table in constants.go.
type User struct {
	ID           uint64     `gorm:"primaryKey" json:"id"`
	Username     string     `gorm:"size:64;uniqueIndex;not null" json:"username"`
	PasswordHash string     `gorm:"size:255;not null" json:"-"`
	FullName     string     `gorm:"size:128" json:"full_name"`
	Email        *string    `gorm:"size:128;uniqueIndex" json:"email,omitempty"`
	Role         Role       `gorm:"size:16;default:viewer;not null" json:"role"`
	IsActive     bool       `gorm:"default:true;not null" json:"is_active"`
	LastLoginAt  *time.Time `json:"last_login_at"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

func (User) TableName() string { return "users" }
