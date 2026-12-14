package service

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// 本地账号密码哈希参数。仅使用 Go 标准库（crypto/hmac + crypto/sha256）。
const (
	// LocalPasswordHashScheme 是持久化编码串的算法标识。
	LocalPasswordHashScheme = "pbkdf2-sha256"
	// LocalPasswordIterations 是 PBKDF2 迭代次数（要求 ≥100000）。
	LocalPasswordIterations = 120000

	localPasswordSaltBytes     = 16
	localPasswordKeyBytes      = 32
	localPasswordMaxIterations = 10_000_000 // 解析旧文件时的上限，避免损坏数据拖垮进程
)

var (
	errInvalidLocalPasswordHash = errors.New("invalid local password hash encoding")

	// dummyLocalSalt / dummyLocalKey 用于未知用户名的假校验，使耗时接近真实校验。
	dummyLocalSalt = []byte("checkism-local-dummy-salt")
	dummyLocalKey  = pbkdf2SHA256([]byte("checkism-local-dummy-password"), dummyLocalSalt, LocalPasswordIterations, localPasswordKeyBytes)
)

// hashLocalPassword 生成带随机盐的 PBKDF2-HMAC-SHA256 编码串：
//
//	pbkdf2-sha256$<iterations>$<base64raw(salt)>$<base64raw(key)>
//
// 调用方只持久化返回的哈希串；明文密码不落盘、不进日志。
func hashLocalPassword(password string) (string, error) {
	salt := make([]byte, localPasswordSaltBytes)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key := pbkdf2SHA256([]byte(password), salt, LocalPasswordIterations, localPasswordKeyBytes)
	return encodeLocalPasswordHash(salt, key, LocalPasswordIterations), nil
}

func encodeLocalPasswordHash(salt, key []byte, iterations int) string {
	return fmt.Sprintf("%s$%d$%s$%s", LocalPasswordHashScheme, iterations,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key))
}

// verifyLocalPassword 以常量时间比较派生密钥与持久化哈希。
// 编码损坏、算法不匹配或密钥长度异常一律视为校验失败。
func verifyLocalPassword(password, encoded string) bool {
	iterations, salt, expected, err := parseLocalPasswordHash(encoded)
	if err != nil {
		return false
	}
	key := pbkdf2SHA256([]byte(password), salt, iterations, len(expected))
	return subtle.ConstantTimeCompare(key, expected) == 1
}

func parseLocalPasswordHash(encoded string) (iterations int, salt, key []byte, err error) {
	parts := strings.Split(encoded, "$")
	if len(parts) != 4 || parts[0] != LocalPasswordHashScheme {
		return 0, nil, nil, errInvalidLocalPasswordHash
	}
	iterations, convErr := strconv.Atoi(parts[1])
	if convErr != nil || iterations < 1 || iterations > localPasswordMaxIterations {
		return 0, nil, nil, errInvalidLocalPasswordHash
	}
	salt, decErr := base64.RawStdEncoding.DecodeString(parts[2])
	if decErr != nil || len(salt) < 8 {
		return 0, nil, nil, errInvalidLocalPasswordHash
	}
	key, decErr = base64.RawStdEncoding.DecodeString(parts[3])
	if decErr != nil || len(key) != localPasswordKeyBytes {
		return 0, nil, nil, errInvalidLocalPasswordHash
	}
	return iterations, salt, key, nil
}

// dummyVerifyLocalPassword 对不存在的用户名执行同等代价的 PBKDF2 计算，
// 再用常量时间比较固定密钥，避免通过响应耗时枚举已注册用户名。
func dummyVerifyLocalPassword(password string) {
	key := pbkdf2SHA256([]byte(password), dummyLocalSalt, LocalPasswordIterations, localPasswordKeyBytes)
	_ = subtle.ConstantTimeCompare(key, dummyLocalKey)
}

// pbkdf2SHA256 是 RFC 8018 PBKDF2 的 HMAC-SHA256 实现（Go 标准库，零第三方依赖）。
// password 为口令，salt 为盐，iterations 为迭代次数，keyLen 为期望派生密钥字节数。
func pbkdf2SHA256(password, salt []byte, iterations, keyLen int) []byte {
	prf := hmac.New(sha256.New, password)
	hashLen := prf.Size()
	numBlocks := (keyLen + hashLen - 1) / hashLen
	out := make([]byte, 0, numBlocks*hashLen)
	var blockIdx [4]byte

	for block := 1; block <= numBlocks; block++ {
		prf.Reset()
		prf.Write(salt)
		blockIdx[0] = byte(block >> 24)
		blockIdx[1] = byte(block >> 16)
		blockIdx[2] = byte(block >> 8)
		blockIdx[3] = byte(block)
		prf.Write(blockIdx[:])

		u := prf.Sum(nil)
		t := make([]byte, hashLen)
		copy(t, u)
		for i := 2; i <= iterations; i++ {
			prf.Reset()
			prf.Write(u)
			u = prf.Sum(u[:0])
			for j := range t {
				t[j] ^= u[j]
			}
		}
		out = append(out, t...)
	}
	if keyLen <= 0 {
		return nil
	}
	return out[:keyLen]
}
