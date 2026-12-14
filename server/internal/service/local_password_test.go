package service

import (
	"encoding/hex"
	"strings"
	"testing"
)

// RFC 8018 / 常见 PBKDF2-HMAC-SHA256 测试向量（P="password", S="salt", dkLen=32）。
func TestPBKDF2SHA256Vectors(t *testing.T) {
	cases := []struct {
		iterations int
		wantHex    string
	}{
		{1, "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b"},
		{2, "ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43"},
		{4096, "c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a"},
	}
	for _, tc := range cases {
		got := hex.EncodeToString(pbkdf2SHA256([]byte("password"), []byte("salt"), tc.iterations, 32))
		if got != tc.wantHex {
			t.Errorf("PBKDF2 iterations=%d = %s, want %s", tc.iterations, got, tc.wantHex)
		}
	}
}

func TestHashLocalPasswordRoundTrip(t *testing.T) {
	const password = "S3cret-Passw0rd!"
	encoded, err := hashLocalPassword(password)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	if !strings.HasPrefix(encoded, LocalPasswordHashScheme+"$") {
		t.Fatalf("encoded hash has unexpected scheme: %q", encoded)
	}
	if strings.Contains(encoded, password) {
		t.Fatal("encoded hash must never contain the plaintext password")
	}
	iterations, salt, key, err := parseLocalPasswordHash(encoded)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if iterations != LocalPasswordIterations || iterations < 100000 {
		t.Fatalf("iterations = %d, want %d (>=100000)", iterations, LocalPasswordIterations)
	}
	if len(salt) != 16 || len(key) != 32 {
		t.Fatalf("salt=%d bytes key=%d bytes, want 16/32", len(salt), len(key))
	}
	if !verifyLocalPassword(password, encoded) {
		t.Fatal("correct password must verify")
	}
	if verifyLocalPassword(password+"x", encoded) {
		t.Fatal("wrong password must not verify")
	}
	if verifyLocalPassword("", encoded) {
		t.Fatal("empty password must not verify")
	}
}

func TestHashLocalPasswordUsesRandomSalt(t *testing.T) {
	const password = "same-password-123"
	a, err := hashLocalPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	b, err := hashLocalPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	if a == b {
		t.Fatal("two hashes of the same password must differ (random per-user salt)")
	}
	if !verifyLocalPassword(password, a) || !verifyLocalPassword(password, b) {
		t.Fatal("both salted hashes must verify")
	}
	_, saltA, _, _ := parseLocalPasswordHash(a)
	_, saltB, _, _ := parseLocalPasswordHash(b)
	if string(saltA) == string(saltB) {
		t.Fatal("salts must differ")
	}
}

func TestVerifyLocalPasswordRejectsTamperedEncodings(t *testing.T) {
	encoded, err := hashLocalPassword("correct-horse-1")
	if err != nil {
		t.Fatal(err)
	}
	parts := strings.Split(encoded, "$")
	// 翻转派生密钥中的一个字符，校验必须失败（常量时间比较不应通过）。
	key := []byte(parts[3])
	if key[len(key)-1] == 'A' {
		key[len(key)-1] = 'B'
	} else {
		key[len(key)-1] = 'A'
	}
	tampered := parts[0] + "$" + parts[1] + "$" + parts[2] + "$" + string(key)
	if verifyLocalPassword("correct-horse-1", tampered) {
		t.Fatal("tampered key must not verify")
	}

	bad := []string{
		"",
		"plaintext",
		"bcrypt$10$abc$def",
		"pbkdf2-sha256$notanumber$AAAA$AAAA",
		"pbkdf2-sha256$0$AAAA$AAAA",
		"pbkdf2-sha256$999999999$AAAA$AAAA",
		"pbkdf2-sha256$120000$AAAA$AAAA", // 盐/密钥长度不合法
		"pbkdf2-sha256$120000$" + parts[2] + "$" + parts[3] + "$extra",
	}
	for _, enc := range bad {
		if verifyLocalPassword("correct-horse-1", enc) {
			t.Errorf("malformed encoding %q must not verify", enc)
		}
	}
}

func TestDummyVerifyDoesNotPanicAndIsStable(t *testing.T) {
	dummyVerifyLocalPassword("anything")
	dummyVerifyLocalPassword("")
	if len(dummyLocalKey) != 32 {
		t.Fatalf("dummy key length = %d, want 32", len(dummyLocalKey))
	}
}
