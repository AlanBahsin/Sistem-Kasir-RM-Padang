package main

import (
	"log"
	"os"
	"pos-nasi-padang-api/internal/config"
	"pos-nasi-padang-api/internal/handlers"
	"pos-nasi-padang-api/internal/middleware"
	"pos-nasi-padang-api/internal/models"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("File .env tidak ditemukan, menggunakan environment sistem")
	}

	config.ConnectDB()

	err := config.DB.AutoMigrate(
		&models.User{},
		&models.Product{},
		&models.Transaction{},
		&models.TransactionDetail{},
		&models.Expense{},
		&models.ShiftClosing{},
		&models.AuditLog{},
	)
	if err != nil {
		log.Fatal("Gagal migrasi database:", err)
	}

	config.SeedInitialData()

	r := gin.Default()
	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"*"},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		AllowCredentials: true,
	}))

	api := r.Group("/api")
	{
		// Auth (Public)
		api.GET("/auth/kasirs", handlers.GetCashierProfiles)
		api.POST("/auth/login-admin", handlers.LoginAdmin)
		api.POST("/auth/login-pin", handlers.LoginKasirPin)

		// Protected Routes (Kasir & Admin)
		protected := api.Group("/")
		protected.Use(middleware.AuthRequired())
		{
			// Produk & Stok
			protected.GET("/products", handlers.GetProducts)
			protected.PATCH("/products/:id/stock", handlers.UpdateProductStock)

			// Transaksi Kasir
			protected.GET("/transactions", handlers.GetTransactions)
			protected.POST("/transactions", handlers.CreateTransaction)
			protected.POST("/transactions/:id/settle", handlers.SettleOpenTable)
			protected.POST("/transactions/:id/void", handlers.VoidTransaction)

			// Pengeluaran & Tutup Kas Buta
			protected.GET("/expenses", handlers.GetExpenses)
			protected.POST("/expenses", handlers.CreateExpense)
			protected.POST("/shift-closing", handlers.SubmitBlindClosing)

			// Admin / Pemilik Only
			admin := protected.Group("/admin")
			admin.Use(middleware.AdminOnly())
			{
				admin.POST("/products", handlers.CreateProduct)
				admin.PUT("/products/:id", handlers.UpdateProduct)
				admin.DELETE("/products/:id", handlers.DeleteProduct)
				admin.GET("/reports/summary", handlers.GetFinancialSummary)
				admin.GET("/users", handlers.GetAllUsers)
				admin.PUT("/profile", handlers.UpdateAdminProfile)
				admin.POST("/kasirs", handlers.CreateCashier)
				admin.PUT("/kasirs/:id", handlers.UpdateCashier)
			}
		}
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Println("Server POS Nasi Padang berjalan di port", port)
	r.Run(":" + port)
}
