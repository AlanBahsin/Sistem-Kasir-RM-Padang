package handlers

import (
	"net/http"
	"os"
	"pos-nasi-padang-api/internal/config"
	"pos-nasi-padang-api/internal/models"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

func generateToken(user models.User) (string, error) {
	claims := jwt.MapClaims{
		"user_id": user.ID,
		"role":    user.Role,
		"exp":     time.Now().Add(24 * time.Hour).Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(os.Getenv("JWT_SECRET")))
}

func GetCashierProfiles(c *gin.Context) {
	var kasirs []models.User
	config.DB.Where("role = ? AND is_active = ?", "kasir", true).Find(&kasirs)
	c.JSON(http.StatusOK, gin.H{"data": kasirs})
}

func LoginAdmin(c *gin.Context) {
	var input struct {
		Email    string `json:"email" binding:"required"`
		Password string `json:"password" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Email dan password wajib diisi"})
		return
	}

	var user models.User
	if err := config.DB.Where("email = ? AND role = ?", input.Email, "admin").First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Akun admin tidak ditemukan"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(input.Password)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Password salah"})
		return
	}

	token, _ := generateToken(user)
	c.JSON(http.StatusOK, gin.H{"token": token, "user": user})
}

func LoginKasirPin(c *gin.Context) {
	var input struct {
		UserID uint   `json:"user_id" binding:"required"`
		Pin    string `json:"pin" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pilih kasir dan masukkan 6 digit PIN"})
		return
	}

	var user models.User
	if err := config.DB.Where("id = ? AND role = ? AND is_active = ?", input.UserID, "kasir", true).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Akun kasir tidak aktif"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Pin), []byte(input.Pin)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "PIN salah"})
		return
	}

	token, _ := generateToken(user)
	c.JSON(http.StatusOK, gin.H{"token": token, "user": user})
}
