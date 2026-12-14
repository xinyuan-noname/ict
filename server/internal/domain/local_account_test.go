package domain

import (
	"strings"
	"testing"
)

func TestNormalizeLocalUsername(t *testing.T) {
	cases := []struct {
		raw  string
		want string
	}{
		{"  Alice  ", "alice"},
		{"ALICE_01", "alice_01"},
		{"小明", "小明"},
		{" 学习 小组 ", "学习 小组"},
		{"Äbc", "Äbc"}, // 只折叠 ASCII，非 ASCII 保持原样
		{"", ""},
		{"   ", ""},
	}
	for _, tc := range cases {
		if got := NormalizeLocalUsername(tc.raw); got != tc.want {
			t.Errorf("NormalizeLocalUsername(%q) = %q, want %q", tc.raw, got, tc.want)
		}
	}
}

func TestValidLocalUsername(t *testing.T) {
	valid := []string{
		"ab",
		"a_b-c.d",
		"user123",
		"小明",
		"学习小组_01",
		"用户123",
		"ＡＢＣ１２３", // Unicode 全角字母/数字
		strings.Repeat("a", 24),
		"张三-李四.王五",
	}
	for _, name := range valid {
		if !ValidLocalUsername(name) {
			t.Errorf("ValidLocalUsername(%q) = false, want true", name)
		}
	}

	invalid := []string{
		"",
		"a",
		strings.Repeat("a", 25),
		"a b",      // 内部空白
		" a",       // 未 trim（调用方须先归一化）
		"a\tb",     // 制表符
		"a\nb",     // 换行
		"a:b",      // 冒号
		"a/b",      // 斜杠
		"a@b",      // @
		"a+b",      // 加号
		"a\x00b",   // 控制字符
		"😀😀",       // emoji
		"用户 名",     // 内部空白
		"名字：测试",    // 全角冒号
		"a\u200bb", // 零宽空格
		"ＡＢ．Ｃ",     // 全角句点不在允许集合
	}
	for _, name := range invalid {
		if ValidLocalUsername(name) {
			t.Errorf("ValidLocalUsername(%q) = true, want false", name)
		}
	}
}

func TestValidLocalPassword(t *testing.T) {
	cases := []struct {
		password string
		want     bool
	}{
		{"", false},
		{"1234567", false},
		{"12345678", true},
		{strings.Repeat("x", 64), true},
		{strings.Repeat("x", 65), false},
		{"密码密码密码密码", true},              // 8 个中文字符
		{"密码密码密码", false},               // 6 个中文字符
		{" pass word ", true},           // 不裁剪，按原样允许空格
		{strings.Repeat("密", 64), true}, // 64 个中文字符
		{strings.Repeat("密", 65), false},
	}
	for _, tc := range cases {
		if got := ValidLocalPassword(tc.password); got != tc.want {
			t.Errorf("ValidLocalPassword(%q) = %v, want %v", tc.password, got, tc.want)
		}
	}
}

func TestLocalOpenID(t *testing.T) {
	id := LocalOpenID("alice")
	if !strings.HasPrefix(id, LocalOpenIDPrefix) {
		t.Fatalf("openId %q must start with %q", id, LocalOpenIDPrefix)
	}
	// local: + sha256 hex (64)
	if len(id) != len(LocalOpenIDPrefix)+64 {
		t.Fatalf("openId %q length = %d, want %d", id, len(id), len(LocalOpenIDPrefix)+64)
	}
	if LocalOpenID("alice") != id {
		t.Fatal("LocalOpenID must be deterministic")
	}
	if LocalOpenID("bob") == id {
		t.Fatal("different usernames must derive different openIds")
	}
	// 归一化后的 "alice" 与 "Alice" 共用同一 openId（调用方传入归一化值）。
	if NormalizeLocalUsername(" Alice ") != "alice" {
		t.Fatal("normalization changed")
	}
	want := "local:2bd806c97f0e00af1a1fc3328fa763a9269723c8db8fac4f93af71db186d6e90"
	if id != want {
		t.Fatalf("LocalOpenID(alice) = %q, want sha256-derived %q", id, want)
	}
}
