package handlers

import (
	"net/http"
	"pos-nasi-padang-api/internal/config"
	"pos-nasi-padang-api/internal/models"

	"github.com/gin-gonic/gin"
)

func GetProducts(c *gin.Context) {
	var products []models.Product
	category := c.Query("category")
	query := config.DB.Order("category asc, name asc")
	if category != "" && category != "Semua" {
		query = query.Where("category = ?", category)
	}
	query.Find(&products)
	c.JSON(http.StatusOK, gin.H{"data": products})
}

func CreateProduct(c *gin.Context) {
	var input models.Product
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := config.DB.Create(&input).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menambah menu"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": input})
}

func UpdateProduct(c *gin.Context) {
	id := c.Param("id")
	var product models.Product
	if err := config.DB.First(&product, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Menu tidak ditemukan"})
		return
	}

	var input models.Product
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	product.Name = input.Name
	product.Category = input.Category
	product.PriceDineIn = input.PriceDineIn
	product.PriceOjol = input.PriceOjol
	product.IsDynamicPrice = input.IsDynamicPrice
	product.DailyStock = input.DailyStock
	product.ImageURL = input.ImageURL

	config.DB.Save(&product)
	c.JSON(http.StatusOK, gin.H{"data": product})
}

func UpdateProductStock(c *gin.Context) {
	id := c.Param("id")
	var input struct {
		DailyStock int `json:"daily_stock"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	config.DB.Model(&models.Product{}).Where("id = ?", id).Update("daily_stock", input.DailyStock)
	c.JSON(http.StatusOK, gin.H{"message": "Stok harian diperbarui"})
}

func DeleteProduct(c *gin.Context) {
	id := c.Param("id")
	config.DB.Delete(&models.Product{}, id)
	c.JSON(http.StatusOK, gin.H{"message": "Menu berhasil dihapus"})
}
