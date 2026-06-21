package auth

import (
	"errors"
	"time"

	"github.com/blockstore/api/internal/models"
	"github.com/golang-jwt/jwt/v5"
)

type Claims struct {
	UserID   uint64      `json:"uid"`
	Username string      `json:"usr"`
	Role     models.Role `json:"role"`
	Kind     string      `json:"k"` // "access" | "refresh"
	jwt.RegisteredClaims
}

type JWTService struct {
	Secret      []byte
	AccessTTL   time.Duration
	RefreshTTL  time.Duration
}

func NewJWT(secret string, accessMinutes, refreshHours int) *JWTService {
	return &JWTService{
		Secret:     []byte(secret),
		AccessTTL:  time.Duration(accessMinutes) * time.Minute,
		RefreshTTL: time.Duration(refreshHours) * time.Hour,
	}
}

func (s *JWTService) Sign(u *models.User, kind string) (string, error) {
	ttl := s.AccessTTL
	if kind == "refresh" {
		ttl = s.RefreshTTL
	}
	c := Claims{
		UserID:   u.ID,
		Username: u.Username,
		Role:     u.Role,
		Kind:     kind,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(ttl)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Issuer:    "block-api",
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, c).SignedString(s.Secret)
}

func (s *JWTService) Parse(token string) (*Claims, error) {
	c := &Claims{}
	t, err := jwt.ParseWithClaims(token, c, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, errors.New("unexpected signing method")
		}
		return s.Secret, nil
	})
	if err != nil || !t.Valid {
		return nil, errors.New("invalid token")
	}
	return c, nil
}
