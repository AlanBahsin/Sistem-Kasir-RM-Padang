package handlers

import (
	"fmt"
	"net/http"
	"pos-nasi-padang-api/internal/config"
	"pos-nasi-padang-api/internal/models"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

// --- PENGELUARAN OPERASIONAL ---
func CreateExpense(c *gin.Context) {
	var input struct {
		Category    string  `json:"category" binding:"required"`
		Description string  `json:"description" binding:"required"`
		Amount      float64 `json:"amount" binding:"required"`
		FundSource  string  `json:"fund_source" binding:"required"` // "laci_kasir" atau "dana_pemilik"
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.GetUint("user_id")
	expense := models.Expense{
		Date:        time.Now(),
		Category:    input.Category,
		Description: input.Description,
		Amount:      input.Amount,
		FundSource:  input.FundSource,
		UserID:      userID,
	}

	config.DB.Create(&expense)

	if input.FundSource == "laci_kasir" {
		config.DB.Create(&models.AuditLog{
			KasirID:    userID,
			Action:     "kas_keluar",
			ItemDetail: input.Description,
			Amount:     input.Amount,
			Reason:     "Pengeluaran dari laci kasir (" + input.Category + ")",
		})
	}

	c.JSON(http.StatusCreated, gin.H{"data": expense})
}

func GetExpenses(c *gin.Context) {
	var expenses []models.Expense
	config.DB.Preload("User").Order("created_at desc").Limit(100).Find(&expenses)
	c.JSON(http.StatusOK, gin.H{"data": expenses})
}

// --- BLIND CLOSING (TUTUP KAS BUTA) ---
func SubmitBlindClosing(c *gin.Context) {
	var input struct {
		InitialCash float64 `json:"initial_cash"`
		ActualCash  float64 `json:"actual_cash" binding:"required"`
		Notes       string  `json:"notes"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	kasirID := c.GetUint("user_id")
	todayStart := time.Now().Truncate(24 * time.Hour)

	var cashSales float64
	config.DB.Model(&models.Transaction{}).
		Where("status = ? AND payment_method = ? AND created_at >= ?", "paid", "cash", todayStart).
		Select("COALESCE(SUM(total_amount), 0)").Scan(&cashSales)

	var drawerExpenses float64
	config.DB.Model(&models.Expense{}).
		Where("fund_source = ? AND created_at >= ?", "laci_kasir", todayStart).
		Select("COALESCE(SUM(amount), 0)").Scan(&drawerExpenses)

	expectedCash := input.InitialCash + cashSales - drawerExpenses
	difference := input.ActualCash - expectedCash
	now := time.Now()

	closing := models.ShiftClosing{
		KasirID:      kasirID,
		OpenedAt:     todayStart,
		ClosedAt:     &now,
		InitialCash:  input.InitialCash,
		ExpectedCash: expectedCash,
		ActualCash:   input.ActualCash,
		Difference:   difference,
		Status:       "closed",
		Notes:        input.Notes,
	}

	config.DB.Create(&closing)
	c.JSON(http.StatusCreated, gin.H{"message": "Laporan tutup kas berhasil dikirim ke Pemilik"})
}

// --- DASHBOARD & LAPORAN KEUANGAN (KHUSUS ADMIN/PEMILIK) ---
func GetFinancialSummary(c *gin.Context) {
	period := c.DefaultQuery("period", "daily")
	now := time.Now()
	var startDate time.Time

	switch period {
	case "weekly":
		startDate = now.AddDate(0, 0, -7)
	case "monthly":
		startDate = now.AddDate(0, -1, 0)
	default:
		startDate = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	}

	var totalRevenue float64
	config.DB.Model(&models.Transaction{}).
		Where("status = ? AND created_at >= ?", "paid", startDate).
		Select("COALESCE(SUM(total_amount), 0)").Scan(&totalRevenue)

	var cashRevenue float64
	config.DB.Model(&models.Transaction{}).
		Where("status = ? AND payment_method = ? AND created_at >= ?", "paid", "cash", startDate).
		Select("COALESCE(SUM(total_amount), 0)").Scan(&cashRevenue)

	var nonCashRevenue float64
	config.DB.Model(&models.Transaction{}).
		Where("status = ? AND payment_method != ? AND created_at >= ?", "paid", "cash", startDate).
		Select("COALESCE(SUM(total_amount), 0)").Scan(&nonCashRevenue)

	var totalExpense float64
	config.DB.Model(&models.Expense{}).
		Where("created_at >= ?", startDate).
		Select("COALESCE(SUM(amount), 0)").Scan(&totalExpense)

	var trxCount int64
	config.DB.Model(&models.Transaction{}).
		Where("status = ? AND created_at >= ?", "paid", startDate).
		Count(&trxCount)

	// Rekap Lauk Terlaris (Best Seller) pada periode terpilih
	type TopItem struct {
		ProductID    uint    `json:"product_id"`
		ProductName  string  `json:"product_name"`
		Category     string  `json:"category"`
		TotalQty     int64   `json:"total_qty"`
		TotalRevenue float64 `json:"total_revenue"`
	}
	var topItems []TopItem
	config.DB.Table("transaction_details").
		Select("transaction_details.product_id, products.name as product_name, products.category, SUM(transaction_details.quantity) as total_qty, SUM(transaction_details.unit_price * transaction_details.quantity) as total_revenue").
		Joins("JOIN transactions ON transactions.id = transaction_details.transaction_id").
		Joins("JOIN products ON products.id = transaction_details.product_id").
		Where("transactions.status = ? AND transactions.created_at >= ?", "paid", startDate).
		Group("transaction_details.product_id, products.name, products.category").
		Order("total_qty desc").
		Limit(15).
		Scan(&topItems)

	var closings []models.ShiftClosing
	config.DB.Preload("Kasir").Order("created_at desc").Limit(20).Find(&closings)

	var auditLogs []models.AuditLog
	config.DB.Preload("Kasir").Order("created_at desc").Limit(30).Find(&auditLogs)

	c.JSON(http.StatusOK, gin.H{
		"period":            period,
		"total_revenue":     totalRevenue,
		"cash_revenue":      cashRevenue,
		"non_cash_revenue":  nonCashRevenue,
		"total_expense":     totalExpense,
		"net_profit":        totalRevenue - totalExpense,
		"transaction_count": trxCount,
		"top_items":         topItems,
		"shift_closings":    closings,
		"audit_logs":        auditLogs,
	})
}

// --- MANAJEMEN AKUN PEMILIK & KASIR (KHUSUS ADMIN) ---
func GetAllUsers(c *gin.Context) {
	var users []models.User
	config.DB.Order("role asc, id asc").Find(&users)
	c.JSON(http.StatusOK, gin.H{"data": users})
}

func UpdateAdminProfile(c *gin.Context) {
	var input struct {
		Name            string `json:"name"`
		Email           string `json:"email" binding:"required,email"`
		CurrentPassword string `json:"current_password" binding:"required"`
		NewPassword     string `json:"new_password"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format input tidak valid"})
		return
	}

	userID := c.GetUint("user_id")
	var user models.User
	if err := config.DB.First(&user, userID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Akun tidak ditemukan"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(input.CurrentPassword)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Password lama salah!"})
		return
	}

	if input.Name != "" {
		user.Name = input.Name
	}
	user.Email = input.Email

	if input.NewPassword != "" {
		if len(input.NewPassword) < 6 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Password baru minimal 6 karakter"})
			return
		}
		hashed, _ := bcrypt.GenerateFromPassword([]byte(input.NewPassword), bcrypt.DefaultCost)
		user.Password = string(hashed)
	}

	if err := config.DB.Save(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui akun (email mungkin sudah dipakai)"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Profil & kredensial pemilik berhasil diperbarui!",
		"user": gin.H{
			"id":    user.ID,
			"name":  user.Name,
			"email": user.Email,
			"role":  user.Role,
		},
	})
}

// Tambah Akun Kasir Baru (PIN 6 Digit)
func CreateCashier(c *gin.Context) {
	var input struct {
		Name string `json:"name" binding:"required"`
		Pin  string `json:"pin" binding:"required,len=6"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nama kasir wajib diisi dan PIN harus tepat 6 digit angka"})
		return
	}

	hashedPin, _ := bcrypt.GenerateFromPassword([]byte(input.Pin), bcrypt.DefaultCost)
	kasir := models.User{
		Name:     input.Name,
		Email:    fmt.Sprintf("kasir-%d@padang.local", time.Now().UnixNano()),
		Pin:      string(hashedPin),
		Role:     "kasir",
		IsActive: true,
	}

	if err := config.DB.Create(&kasir).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat akun kasir: " + err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"data": kasir})
}

// Ganti PIN / Nama / Status Aktif Kasir oleh Admin
func UpdateCashier(c *gin.Context) {
	id := c.Param("id")
	var kasir models.User
	if err := config.DB.Where("id = ? AND role = ?", id, "kasir").First(&kasir).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Akun kasir tidak ditemukan"})
		return
	}

	var input struct {
		Name     string `json:"name"`
		Pin      string `json:"pin"`
		IsActive *bool  `json:"is_active"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if input.Name != "" {
		kasir.Name = input.Name
	}
	if input.Pin != "" {
		if len(input.Pin) != 6 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "PIN kasir harus tepat 6 digit angka"})
			return
		}
		hashedPin, _ := bcrypt.GenerateFromPassword([]byte(input.Pin), bcrypt.DefaultCost)
		kasir.Pin = string(hashedPin)
	}
	if input.IsActive != nil {
		kasir.IsActive = *input.IsActive
	}

	config.DB.Save(&kasir)
	c.JSON(http.StatusOK, gin.H{"message": "Data kasir berhasil diperbarui", "data": kasir})
}
