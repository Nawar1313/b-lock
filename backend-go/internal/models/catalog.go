package models

import (
	"time"

	"gorm.io/gorm"
)

// Category groups products for browsing, reporting, and promotions. Replaces
// the free-text `category` column that previously lived on Product.
type Category struct {
	ID        uint64    `gorm:"primaryKey" json:"id"`
	Name      string    `gorm:"size:64;uniqueIndex;not null" json:"name"`
	Slug      string    `gorm:"size:64;uniqueIndex;not null" json:"slug"`
	Icon      string    `gorm:"size:32" json:"icon"`
	SortOrder int       `gorm:"default:0;index" json:"sort_order"`
	IsActive  bool      `gorm:"default:true;not null" json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (Category) TableName() string { return "categories" }

// Supplier is a vendor that ships inventory to the store. A product has a
// default supplier (Product.SupplierID) but actual shipments can come from
// any supplier — the link on Shipment is the authoritative one.
type Supplier struct {
	ID           uint64    `gorm:"primaryKey" json:"id"`
	Name         string    `gorm:"size:255;not null;index" json:"name"`
	ContactName  string    `gorm:"size:128" json:"contact_name"`
	ContactEmail string    `gorm:"size:128" json:"contact_email"`
	ContactPhone string    `gorm:"size:32" json:"contact_phone"`
	PaymentTerms string    `gorm:"size:64" json:"payment_terms"`
	Notes        string    `gorm:"type:text" json:"notes"`
	IsActive     bool      `gorm:"default:true;not null;index" json:"is_active"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

func (Supplier) TableName() string { return "suppliers" }

// Product is a sellable item. Quantity is a denormalized cache of
// SUM(lots.remaining_qty) for fast queries; always call SyncProductQuantity
// after any movement instead of writing to it directly.
//
// CategoryID is required (RESTRICT on delete); SupplierID is required and
// represents the default supplier for new shipments, but a shipment can
// override it.
type Product struct {
	ID               uint64        `gorm:"primaryKey" json:"id"`
	SKU              string        `gorm:"size:32;uniqueIndex;not null" json:"sku"`
	Name             string        `gorm:"size:255;not null" json:"name"`
	CategoryID       uint64        `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"category_id"`
	SupplierID       uint64        `gorm:"not null;index;constraint:OnDelete:RESTRICT" json:"supplier_id"`
	Quantity         int           `gorm:"default:0;not null" json:"quantity"`
	MinQty           int           `gorm:"default:0;not null;column:min_qty" json:"min_qty"`
	Price            float64       `gorm:"not null" json:"price"`
	Unit             ProductUnit   `gorm:"size:16;default:each;not null" json:"unit"`
	TracksExpiration bool          `gorm:"default:false;not null" json:"tracks_expiration"`
	Status           ProductStatus `gorm:"size:8;default:good;not null;index" json:"status"`
	Barcode          *string       `gorm:"size:64;uniqueIndex" json:"barcode,omitempty"`
	ImageURL         string        `gorm:"size:255" json:"image_url"`
	CreatedAt        time.Time     `json:"created_at"`
	UpdatedAt        time.Time     `json:"updated_at"`

	Category *Category `gorm:"foreignKey:CategoryID;references:ID" json:"category,omitempty"`
	Supplier *Supplier `gorm:"foreignKey:SupplierID;references:ID" json:"supplier,omitempty"`
}

func (Product) TableName() string { return "products" }

// computeStatus keeps Product.Status in sync with Quantity vs MinQty.
// Replaces the MySQL trigger from the original schema.
func (p *Product) computeStatus() {
	switch {
	case p.Quantity <= 0:
		p.Status = ProductStatusOut
	case p.Quantity < p.MinQty:
		p.Status = ProductStatusLow
	default:
		p.Status = ProductStatusGood
	}
}

func (p *Product) BeforeCreate(*gorm.DB) error { p.computeStatus(); return nil }
func (p *Product) BeforeUpdate(*gorm.DB) error { p.computeStatus(); return nil }
