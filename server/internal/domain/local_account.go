package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// 自托管本地账号（local account）规则。
//
// 用户名规则（按归一化后的形式校验）：
//   - 先去掉首尾空白（Unicode 空白），再只把 ASCII A–Z 折叠为小写；
//     非 ASCII 字符按原样比较（例如「小明」与「小明」大小写无关，但「Ä」与「ä」视为不同）。
//   - 长度 2–24 个字符（rune，不是字节）。
//   - 只允许 Unicode 字母、Unicode 数字，以及 `_`、`-`、`.`。
//     空白、控制字符、冒号、`@`、`/`、emoji 等一律拒绝。
//
// 密码规则：8–64 个字符（rune），不裁剪空白；只存 PBKDF2-HMAC-SHA256 哈希。
const (
	LocalOpenIDPrefix = "local:"

	LocalUsernameMinLen = 2
	LocalUsernameMaxLen = 24

	LocalPasswordMinLen = 8
	LocalPasswordMaxLen = 64
)

// LocalCredential 是本地账号的凭据记录，与 UserProfile 分开保存，
// 保证密码哈希永远不会进入用户档案或接口响应。
// 文件存储以归一化后的 Username 为唯一键；PasswordHash 为不透明编码串。
type LocalCredential struct {
	Username     string    `json:"username"`
	UserID       string    `json:"userId"`
	PasswordHash string    `json:"passwordHash"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

// NormalizeLocalUsername 去掉首尾空白并折叠 ASCII 大小写，作为唯一性键。
// 非 ASCII 字符保持不变，避免 Unicode 大小写折叠引入组合字符等歧义。
func NormalizeLocalUsername(raw string) string {
	trimmed := strings.TrimSpace(raw)
	var b strings.Builder
	b.Grow(len(trimmed))
	for _, r := range trimmed {
		if r >= 'A' && r <= 'Z' {
			r += 'a' - 'A'
		}
		b.WriteRune(r)
	}
	return b.String()
}

// ValidLocalUsername 校验归一化后的用户名是否合法（规则见包注释）。
func ValidLocalUsername(normalized string) bool {
	if !utf8.ValidString(normalized) {
		return false
	}
	n := utf8.RuneCountInString(normalized)
	if n < LocalUsernameMinLen || n > LocalUsernameMaxLen {
		return false
	}
	for _, r := range normalized {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || r == '_' || r == '-' || r == '.' {
			continue
		}
		return false
	}
	return true
}

// ValidLocalPassword 校验密码长度：8–64 个字符（rune），不做裁剪。
func ValidLocalPassword(password string) bool {
	if !utf8.ValidString(password) {
		return false
	}
	n := utf8.RuneCountInString(password)
	return n >= LocalPasswordMinLen && n <= LocalPasswordMaxLen
}

// LocalOpenID 由归一化用户名派生稳定的本地 openId（sha256 十六进制，带 local: 前缀）。
// 与华为 openId、微信 namespaced openId 不相交；同一用户名的重复注册会命中同一档案。
func LocalOpenID(normalizedUsername string) string {
	sum := sha256.Sum256([]byte(normalizedUsername))
	return LocalOpenIDPrefix + hex.EncodeToString(sum[:])
}
