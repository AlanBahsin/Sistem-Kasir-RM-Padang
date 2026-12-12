package models

import "time"

type User struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Name      string    `gorm:"not null" json:"name"`
	Email     string    `gorm:"unique" json:"email"`
	Password  string    `json:"-"`
	Pin       string    `json:"-"`
	Role      string    `gorm:"not null" json:"role"` // "admin" atau "kasir"
	IsActive  bool      `gorm:"default:true" json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
}

type Product struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	Name           string    `gorm:"not null" json:"name"`
	Category       string    `gorm:"not null" json:"category"` // Ayam, Daging, Ikan, Sayur, Minuman, Paket
	PriceDineIn    float64   `gorm:"not null" json:"price_dine_in"`
	PriceOjol      float64   `gorm:"not null" json:"price_ojol"`
	IsDynamicPrice bool      `gorm:"default:false" json:"is_dynamic_price"`
	DailyStock     int       `gorm:"default:0" json:"daily_stock"`
	ImageURL       string    `json:"image_url"`
	CreatedAt      time.Time `json:"created_at"`
}

type Transaction struct {
	ID            uint                `gorm:"primaryKey" json:"id"`
	ReceiptNumber string              `gorm:"unique;not null" json:"receipt_number"`
	OrderType     string              `gorm:"not null" json:"order_type"` // "rames", "hidang", "bungkus", "ojol"
	TableNumber   string              `json:"table_number"`
	TotalAmount   float64             `gorm:"not null" json:"total_amount"`
	CashTendered  float64             `json:"cash_tendered"`
	ChangeAmount  float64             `json:"change_amount"`
	PaymentMethod string              `gorm:"not null" json:"payment_method"` // "cash", "qris", "transfer"
	Status        string              `gorm:"default:'paid'" json:"status"`   // "paid", "open_table", "void"
	KasirID       uint                `json:"kasir_id"`
	Kasir         User                `gorm:"foreignKey:KasirID" json:"kasir"`
	Details       []TransactionDetail `gorm:"foreignKey:TransactionID" json:"details"`
	CreatedAt     time.Time           `json:"created_at"`
}

type TransactionDetail struct {
	ID            uint    `gorm:"primaryKey" json:"id"`
	TransactionID uint    `json:"transaction_id"`
	ProductID     uint    `json:"product_id"`
	Product       Product `gorm:"foreignKey:ProductID" json:"product"`
	BundleGroup   string  `json:"bundle_group"` // Misal: "Bungkus #1", "Bungkus #2"
	Quantity      int     `gorm:"not null" json:"quantity"`
	UnitPrice     float64 `gorm:"not null" json:"unit_price"`
	Notes         string  `json:"notes"`
}

type Expense struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Date        time.Time `gorm:"not null" json:"date"`
	Category    string    `gorm:"not null" json:"category"`
	Description string    `gorm:"not null" json:"description"`
	Amount      float64   `gorm:"not null" json:"amount"`
	FundSource  string    `gorm:"not null" json:"fund_source"` // "laci_kasir" atau "dana_pemilik"
	UserID      uint      `json:"user_id"`
	User        User      `gorm:"foreignKey:UserID" json:"user"`
	CreatedAt   time.Time `json:"created_at"`
}

type ShiftClosing struct {
	ID           uint       `gorm:"primaryKey" json:"id"`
	KasirID      uint       `json:"kasir_id"`
	Kasir        User       `gorm:"foreignKey:KasirID" json:"kasir"`
	OpenedAt     time.Time  `json:"opened_at"`
	ClosedAt     *time.Time `json:"closed_at"`
	InitialCash  float64    `json:"initial_cash"`
	ExpectedCash float64    `json:"expected_cash"`
	ActualCash   float64    `json:"actual_cash"`
	Difference   float64    `json:"difference"`
	Status       string     `gorm:"default:'open'" json:"status"` // "open" atau "closed"
	Notes        string     `json:"notes"`
}

type AuditLog struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	KasirID    uint      `json:"kasir_id"`
	Kasir      User      `gorm:"foreignKey:KasirID" json:"kasir"`
	Action     string    `gorm:"not null" json:"action"` // "void_transaction", "delete_item", "kas_keluar"
	ItemDetail string    `json:"item_detail"`
	Amount     float64   `json:"amount"`
	Reason     string    `gorm:"not null" json:"reason"`
	CreatedAt  time.Time `json:"created_at"`
}
