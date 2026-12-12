package handlers

import (
	"fmt"
	"net/http"
	"pos-nasi-padang-api/internal/config"
	"pos-nasi-padang-api/internal/models"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type CreateTransactionInput struct {
	OrderType     string  `json:"order_type" binding:"required"` // "rames", "hidang", "bungkus", "ojol"
	TableNumber   string  `json:"table_number"`
	CashTendered  float64 `json:"cash_tendered"`
	PaymentMethod string  `json:"payment_method" binding:"required"` // "cash", "qris", "transfer"
	Status        string  `json:"status"`                            // "paid" atau "open_table"
	Details       []struct {
		ProductID   uint    `json:"product_id" binding:"required"`
		BundleGroup string  `json:"bundle_group"`
		Quantity    int     `json:"quantity" binding:"required"`
		UnitPrice   float64 `json:"unit_price" binding:"required"`
		Notes       string  `json:"notes"`
	} `json:"details" binding:"required"`
}

func CreateTransaction(c *gin.Context) {
	var input CreateTransactionInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	kasirID := c.GetUint("user_id")
	status := input.Status
	if status == "" {
		if input.OrderType == "hidang" {
			status = "open_table"
		} else {
			status = "paid"
		}
	}

	var totalAmount float64
	var details []models.TransactionDetail
	for _, d := range input.Details {
		totalAmount += d.UnitPrice * float64(d.Quantity)
		details = append(details, models.TransactionDetail{
			ProductID:   d.ProductID,
			BundleGroup: d.BundleGroup,
			Quantity:    d.Quantity,
			UnitPrice:   d.UnitPrice,
			Notes:       d.Notes,
		})
	}

	changeAmount := 0.0
	if status == "paid" && input.PaymentMethod == "cash" && input.CashTendered >= totalAmount {
		changeAmount = input.CashTendered - totalAmount
	}

	receiptNo := fmt.Sprintf("PDG-%s-%d", time.Now().Format("20060102"), time.Now().Unix()%100000)

	trx := models.Transaction{
		ReceiptNumber: receiptNo,
		OrderType:     input.OrderType,
		TableNumber:   input.TableNumber,
		TotalAmount:   totalAmount,
		CashTendered:  input.CashTendered,
		ChangeAmount:  changeAmount,
		PaymentMethod: input.PaymentMethod,
		Status:        status,
		KasirID:       kasirID,
		Details:       details,
	}

	err := config.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&trx).Error; err != nil {
			return err
		}
		for _, d := range input.Details {
			if err := tx.Model(&models.Product{}).
				Where("id = ? AND daily_stock >= ?", d.ProductID, d.Quantity).
				UpdateColumn("daily_stock", gorm.Expr("daily_stock - ?", d.Quantity)).Error; err != nil {
				return err
			}
		}
		return nil
	})

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan transaksi"})
		return
	}

	config.DB.Preload("Details.Product").Preload("Kasir").First(&trx, trx.ID)
	c.JSON(http.StatusCreated, gin.H{"data": trx})
}

func GetTransactions(c *gin.Context) {
	var trxs []models.Transaction
	status := c.Query("status")
	query := config.DB.Preload("Details.Product").Preload("Kasir").Order("created_at desc")
	if status != "" {
		query = query.Where("status = ?", status)
	}
	query.Limit(100).Find(&trxs)
	c.JSON(http.StatusOK, gin.H{"data": trxs})
}

// Pelunasan Meja Hidang (Open Table -> Paid)
func SettleOpenTable(c *gin.Context) {
	id := c.Param("id")
	var input struct {
		PaymentMethod string  `json:"payment_method" binding:"required"`
		CashTendered  float64 `json:"cash_tendered"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var trx models.Transaction
	if err := config.DB.First(&trx, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi meja tidak ditemukan"})
		return
	}

	trx.PaymentMethod = input.PaymentMethod
	trx.CashTendered = input.CashTendered
	if input.PaymentMethod == "cash" && input.CashTendered >= trx.TotalAmount {
		trx.ChangeAmount = input.CashTendered - trx.TotalAmount
	}
	trx.Status = "paid"
	config.DB.Save(&trx)

	config.DB.Preload("Details.Product").Preload("Kasir").First(&trx, trx.ID)
	c.JSON(http.StatusOK, gin.H{"data": trx})
}

// Void Transaksi + Wajib Catat Audit Log
func VoidTransaction(c *gin.Context) {
	id := c.Param("id")
	var input struct {
		Reason string `json:"reason" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Alasan pembatalan wajib diisi"})
		return
	}

	kasirID := c.GetUint("user_id")
	var trx models.Transaction
	if err := config.DB.Preload("Details").First(&trx, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi tidak ditemukan"})
		return
	}

	config.DB.Transaction(func(tx *gorm.DB) error {
		trx.Status = "void"
		tx.Save(&trx)

		// Kembalikan stok lauk
		for _, d := range trx.Details {
			tx.Model(&models.Product{}).Where("id = ?", d.ProductID).
				UpdateColumn("daily_stock", gorm.Expr("daily_stock + ?", d.Quantity))
		}

		// Rekam ke Audit Log
		audit := models.AuditLog{
			KasirID:    kasirID,
			Action:     "void_transaction",
			ItemDetail: fmt.Sprintf("Struk %s (%s)", trx.ReceiptNumber, trx.OrderType),
			Amount:     trx.TotalAmount,
			Reason:     input.Reason,
		}
		return tx.Create(&audit).Error
	})

	c.JSON(http.StatusOK, gin.H{"message": "Transaksi dibatalkan dan tercatat di audit log"})
}
