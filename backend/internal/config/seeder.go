package config

import (
	"log"
	"pos-nasi-padang-api/internal/models"

	"golang.org/x/crypto/bcrypt"
)

func SeedInitialData() {
	var userCount int64
	DB.Model(&models.User{}).Count(&userCount)
	if userCount == 0 {
		adminPass, _ := bcrypt.GenerateFromPassword([]byte("admin123"), bcrypt.DefaultCost)
		kasirPin, _ := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)

		users := []models.User{
			{
				Name:     "Pemilik Restoran",
				Email:    "admin@padang.com",
				Password: string(adminPass),
				Role:     "admin",
				IsActive: true,
			},
			{
				Name:     "Kasir Shift 1",
				Pin:      string(kasirPin),
				Role:     "kasir",
				IsActive: true,
			},
		}
		DB.Create(&users)
		log.Println("Seeder User berhasil: Admin (admin@padang.com / admin123) & Kasir (PIN: 123456)")
	}

	var productCount int64
	DB.Model(&models.Product{}).Count(&productCount)
	if productCount == 0 {
		products := []models.Product{
			{Name: "Nasi Putih + Kuah & Sambal", Category: "Paket", PriceDineIn: 6000, PriceOjol: 8000, DailyStock: 200},
			{Name: "Rendang Daging", Category: "Daging", PriceDineIn: 18000, PriceOjol: 22000, DailyStock: 50},
			{Name: "Dendeng Balado / Batokok", Category: "Daging", PriceDineIn: 18000, PriceOjol: 22000, DailyStock: 40},
			{Name: "Ayam Pop", Category: "Ayam", PriceDineIn: 16000, PriceOjol: 20000, DailyStock: 60},
			{Name: "Ayam Bakar Padang", Category: "Ayam", PriceDineIn: 16000, PriceOjol: 20000, DailyStock: 50},
			{Name: "Ayam Gulai", Category: "Ayam", PriceDineIn: 15000, PriceOjol: 19000, DailyStock: 50},
			{Name: "Gulai Kepala Kakap", Category: "Ikan", PriceDineIn: 45000, PriceOjol: 55000, IsDynamicPrice: true, DailyStock: 15},
			{Name: "Ikan Tongkol Asam Padeh", Category: "Ikan", PriceDineIn: 14000, PriceOjol: 18000, DailyStock: 35},
			{Name: "Telur Dadar Padang", Category: "Paket", PriceDineIn: 10000, PriceOjol: 13000, DailyStock: 60},
			{Name: "Perkedel Kentang", Category: "Sayur", PriceDineIn: 5000, PriceOjol: 7000, DailyStock: 80},
			{Name: "Gulai Tunjang / Kikil", Category: "Daging", PriceDineIn: 18000, PriceOjol: 22000, DailyStock: 30},
			{Name: "Sayur Nangka + Daun Singkong", Category: "Sayur", PriceDineIn: 5000, PriceOjol: 7000, DailyStock: 100},
			{Name: "Es Teh Manis", Category: "Minuman", PriceDineIn: 5000, PriceOjol: 7000, DailyStock: 150},
			{Name: "Jus Alpukat", Category: "Minuman", PriceDineIn: 12000, PriceOjol: 15000, DailyStock: 40},
		}
		DB.Create(&products)
		log.Println("Seeder Menu Lauk Padang berhasil ditambahkan!")
	}
}
