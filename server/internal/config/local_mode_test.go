package config

import (
	"strings"
	"testing"
)

func TestSelfCheckLocalModeAllowsNoHuaweiCredentials(t *testing.T) {
	c := realConfig()
	c.AuthMode = ModeLocal
	c.HuaweiClientID = ""
	c.HuaweiClientSecret = ""
	c.HwsimBase = ""
	if problems := c.SelfCheck(); len(problems) > 0 {
		t.Fatalf("local mode should pass without Huawei credentials: %v", problems)
	}
	if !c.IsLocal() || c.IsMock() {
		t.Fatalf("mode helpers mismatch")
	}
}

func TestSelfCheckLocalModeRejectsHuaweiCredentials(t *testing.T) {
	c := realConfig()
	c.AuthMode = ModeLocal
	problems := c.SelfCheck()
	if !contains(problems, "local mode must not carry Huawei credentials") {
		t.Fatalf("expected credential rejection, got %v", problems)
	}
}

func TestSelfCheckLocalModeRejectsHwsim(t *testing.T) {
	c := realConfig()
	c.AuthMode = ModeLocal
	c.HuaweiClientID = ""
	c.HuaweiClientSecret = ""
	c.HwsimBase = "http://127.0.0.1:8081"
	problems := c.SelfCheck()
	if !contains(problems, "local mode must not set HWSIM_BASE_URL") {
		t.Fatalf("expected hwsim rejection, got %v", problems)
	}
}

func TestLocalModeAcceptsWebSessionPlatform(t *testing.T) {
	// 本地会话的 web 平台由 LocalAuthService 单独映射，不应改变华为 allowed platforms。
	c := realConfig()
	c.AuthMode = ModeLocal
	c.HuaweiClientID = ""
	c.HuaweiClientSecret = ""
	if strings.Contains(strings.Join(c.SelfCheck(), ";"), "invalid ALLOWED_PLATFORMS") {
		t.Fatalf("unexpected allowed-platform rejection: %v", c.SelfCheck())
	}
}
