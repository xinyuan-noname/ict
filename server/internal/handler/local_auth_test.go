package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"ict/server/internal/adapter/store/filestore"
	"ict/server/internal/config"
	"ict/server/internal/domain"
	"ict/server/internal/middleware"
	"ict/server/internal/platform/logx"
	"ict/server/internal/platform/ratelimit"
	"ict/server/internal/service"
)

type httpClock struct{}

func (httpClock) Now() time.Time { return time.Now().UTC() }

type localHTTPStack struct {
	handler  http.Handler
	store    *filestore.Store
	localSvc *service.LocalAuthService
}

func newLocalHTTPStack(t *testing.T) *localHTTPStack {
	t.Helper()
	store, err := filestore.OpenWithOptions(
		filepath.Join(t.TempDir(), "auth.json"),
		filestore.Options{Namespace: "real-mock", Mode: "mock"},
	)
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	logger := logx.New(io.Discard, "error")
	clock := httpClock{}
	sessions := &service.SessionService{
		Sessions: store, Users: store, Clock: clock,
		TTL: 24 * time.Hour, MaxAbsolute: 168 * time.Hour, RenewRatio: 0.2,
		Pepper: []byte("test-pepper-0123456789"),
	}
	localSvc := &service.LocalAuthService{
		Users: store, Credentials: store, Sessions: sessions, Clock: clock, Logger: logger,
		LoginLimiter:    ratelimit.New(10, time.Minute),
		RegisterLimiter: ratelimit.New(30, time.Minute),
	}
	// 仅用到 Authenticate/Logout 的既有认证服务；不构造华为/微信上游。
	authSvc := service.NewAuthService(service.Options{
		Users: store, Sessions: sessions, Clock: clock, Logger: logger,
		LoginLimiter:      ratelimit.New(10, time.Minute),
		CredentialLimiter: ratelimit.New(100, time.Minute),
		GlobalLimiter:     ratelimit.New(300, time.Minute),
	})
	srv := &Server{Deps: Deps{
		Cfg:  &config.Config{Env: "development", Version: "1.0.0"},
		Auth: authSvc, LocalAuth: localSvc, Sessions: sessions,
		Storage: store, Log: logger, StartedAt: time.Now(),
	}}
	// 与 main.go 一致：TraceID → CORS → 路由。
	root := middleware.TraceID()(middleware.CORS()(srv.Routes()))
	return &localHTTPStack{handler: root, store: store, localSvc: localSvc}
}

func (s *localHTTPStack) do(method, path string, body any, bearer string) (*httptest.ResponseRecorder, map[string]any) {
	var reader io.Reader
	if body != nil {
		switch v := body.(type) {
		case string:
			reader = strings.NewReader(v)
		default:
			raw, _ := json.Marshal(body)
			reader = bytes.NewReader(raw)
		}
	}
	req := httptest.NewRequest(method, path, reader)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	rec := httptest.NewRecorder()
	s.handler.ServeHTTP(rec, req)
	var out map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec, out
}

func TestLocalAuthHTTPAvailability(t *testing.T) {
	st := newLocalHTTPStack(t)
	rec, out := st.do(http.MethodGet, "/v1/auth/local/availability", nil, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %v", rec.Code, out)
	}
	if out["enabled"] != true || out["signupEnabled"] != true {
		t.Fatalf("availability body = %v, want enabled=true signupEnabled=true", out)
	}
	tid, _ := out["traceId"].(string)
	if tid == "" || tid != rec.Header().Get("X-Trace-Id") {
		t.Fatalf("traceId = %q, header = %q", tid, rec.Header().Get("X-Trace-Id"))
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("Cache-Control = %q", rec.Header().Get("Cache-Control"))
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Fatalf("Access-Control-Allow-Origin = %q", rec.Header().Get("Access-Control-Allow-Origin"))
	}
	if len(out) != 3 {
		t.Fatalf("availability must contain exactly enabled/signupEnabled/traceId, got %v", out)
	}
}

func TestLocalAuthHTTPRegisterLoginLifecycle(t *testing.T) {
	st := newLocalHTTPStack(t)
	const password = "http-password-123"
	regBody := map[string]any{
		"username": "Alice_HTTP", "password": password, "platform": "web", "clientVersion": "1.0.0",
	}
	rec, reg := st.do(http.MethodPost, "/v1/auth/local/register", regBody, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("register status = %d, body = %v", rec.Code, reg)
	}
	if len(reg) != 5 {
		t.Fatalf("register response keys = %v, want sessionToken/expiresAt/user/firstLogin/traceId", reg)
	}
	rawReg := rec.Body.String()
	if strings.Contains(rawReg, password) || strings.Contains(rawReg, "pbkdf2") || strings.Contains(rawReg, "passwordHash") {
		t.Fatalf("register response leaks credential data: %s", rawReg)
	}
	regToken, _ := reg["sessionToken"].(string)
	if len(regToken) != 46 || !strings.HasPrefix(regToken, "s1_") {
		t.Fatalf("sessionToken = %q", regToken)
	}
	if reg["firstLogin"] != true {
		t.Fatalf("firstLogin = %v, want true", reg["firstLogin"])
	}
	if tid, _ := reg["traceId"].(string); tid == "" || tid != rec.Header().Get("X-Trace-Id") {
		t.Fatalf("register traceId = %q", reg["traceId"])
	}
	expiresAt, _ := reg["expiresAt"].(string)
	parsed, err := time.Parse(time.RFC3339, expiresAt)
	if err != nil {
		t.Fatalf("expiresAt %q is not RFC3339: %v", expiresAt, err)
	}
	if parsed.Location() != time.UTC || !strings.HasSuffix(expiresAt, "Z") {
		t.Fatalf("expiresAt %q must be RFC3339 UTC", expiresAt)
	}
	if d := time.Until(parsed); d < 23*time.Hour || d > 25*time.Hour {
		t.Fatalf("expiresAt %q not ~24h from now", expiresAt)
	}
	regUser, _ := reg["user"].(map[string]any)
	if regUser["userId"] == "" || regUser["displayName"] != "Alice_HTTP" {
		t.Fatalf("register user = %v", regUser)
	}
	if _, hasAvatar := regUser["avatarUrl"]; hasAvatar {
		t.Fatalf("local account response must not include avatarUrl: %v", regUser)
	}
	userID, _ := regUser["userId"].(string)
	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Fatal("register response must include CORS header")
	}

	// 本地会话可直接用于既有 /v1/auth/me、/v1/auth/session/validate、/v1/auth/logout。
	rec, me := st.do(http.MethodGet, "/v1/auth/me", nil, regToken)
	if rec.Code != http.StatusOK {
		t.Fatalf("me status = %d, body = %v", rec.Code, me)
	}
	if me["platform"] != "web" || me["user"].(map[string]any)["userId"] != userID || me["user"].(map[string]any)["displayName"] != "Alice_HTTP" {
		t.Fatalf("me = %v", me)
	}
	rec, val := st.do(http.MethodPost, "/v1/auth/session/validate", map[string]any{"sessionToken": regToken}, "")
	if rec.Code != http.StatusOK || val["valid"] != true {
		t.Fatalf("validate status = %d, body = %v", rec.Code, val)
	}
	if val["user"].(map[string]any)["userId"] != userID {
		t.Fatalf("validate user = %v", val["user"])
	}

	// 登录：ASCII 大小写 + 首尾空白归一化，firstLogin=false，同账号、新会话。
	loginBody := map[string]any{"username": "  alice_http  ", "password": password, "platform": "ios"}
	rec, login := st.do(http.MethodPost, "/v1/auth/local/login", loginBody, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("login status = %d, body = %v", rec.Code, login)
	}
	if login["firstLogin"] != false {
		t.Fatalf("login firstLogin = %v, want false", login["firstLogin"])
	}
	loginToken, _ := login["sessionToken"].(string)
	if len(loginToken) != 46 || loginToken == regToken {
		t.Fatalf("login must issue a fresh session token, got %q", loginToken)
	}
	if login["user"].(map[string]any)["userId"] != userID {
		t.Fatalf("login user = %v", login["user"])
	}
	if login["user"].(map[string]any)["displayName"] != "Alice_HTTP" {
		t.Fatalf("login displayName = %v", login["user"])
	}
	if _, err := time.Parse(time.RFC3339, login["expiresAt"].(string)); err != nil {
		t.Fatalf("login expiresAt invalid: %v", login["expiresAt"])
	}
	rec, me = st.do(http.MethodGet, "/v1/auth/me", nil, loginToken)
	if rec.Code != http.StatusOK || me["platform"] != "ios" {
		t.Fatalf("me with login token: status=%d body=%v", rec.Code, me)
	}

	// 登出第一个会话：仅该 token 失效，第二个会话仍有效。
	rec, logout := st.do(http.MethodPost, "/v1/auth/logout", map[string]any{"sessionToken": regToken}, "")
	if rec.Code != http.StatusOK || logout["success"] != true {
		t.Fatalf("logout status = %d, body = %v", rec.Code, logout)
	}
	rec, out := st.do(http.MethodPost, "/v1/auth/session/validate", map[string]any{"sessionToken": regToken}, "")
	if rec.Code != http.StatusUnauthorized || out["code"] != "AUTH_013" {
		t.Fatalf("revoked local token: status=%d body=%v, want 401 AUTH_013", rec.Code, out)
	}
	if rec, me = st.do(http.MethodGet, "/v1/auth/me", nil, loginToken); rec.Code != http.StatusOK {
		t.Fatalf("second session must stay valid after first logout: %d %v", rec.Code, me)
	}

	// 重复注册（大小写/空白归一化后同名）：400 AUTH_006，不泄露用户数据/新会话。
	rec, dup := st.do(http.MethodPost, "/v1/auth/local/register", map[string]any{
		"username": "ALICE_HTTP", "password": "another-password-9", "platform": "web",
	}, "")
	if rec.Code != http.StatusBadRequest || dup["code"] != "AUTH_006" {
		t.Fatalf("duplicate register: status=%d body=%v, want 400 AUTH_006", rec.Code, dup)
	}
	if _, hasToken := dup["sessionToken"]; hasToken {
		t.Fatal("duplicate register must not return a session token")
	}
	if _, hasUser := dup["user"]; hasUser {
		t.Fatal("duplicate register must not return user data")
	}
	if dup["traceId"] == "" {
		t.Fatal("error envelope must contain traceId")
	}

	// 密码错误：400 AUTH_006（与重复注册同码，前端映射「账号已存在」仅用于注册上下文）。
	rec, bad := st.do(http.MethodPost, "/v1/auth/local/login", map[string]any{
		"username": "Alice_HTTP", "password": "wrong-password-9", "platform": "web",
	}, "")
	if rec.Code != http.StatusBadRequest || bad["code"] != "AUTH_006" {
		t.Fatalf("wrong password: status=%d body=%v, want 400 AUTH_006", rec.Code, bad)
	}
	if _, hasToken := bad["sessionToken"]; hasToken {
		t.Fatal("wrong password must not return a session token")
	}

	// 禁用账号：密码正确返回 403 AUTH_010；既有会话也随档案禁用失效。
	if err := st.store.SetStatus(context.Background(), userID, domain.StatusDisabled); err != nil {
		t.Fatal(err)
	}
	rec, disabled := st.do(http.MethodPost, "/v1/auth/local/login", map[string]any{
		"username": "Alice_HTTP", "password": password, "platform": "web",
	}, "")
	if rec.Code != http.StatusForbidden || disabled["code"] != "AUTH_010" {
		t.Fatalf("disabled login: status=%d body=%v, want 403 AUTH_010", rec.Code, disabled)
	}
	rec, me = st.do(http.MethodGet, "/v1/auth/me", nil, loginToken)
	if rec.Code != http.StatusForbidden || me["code"] != "AUTH_010" {
		t.Fatalf("me on disabled account: status=%d body=%v, want 403 AUTH_010", rec.Code, me)
	}
	if err := st.store.SetStatus(context.Background(), userID, domain.StatusActive); err != nil {
		t.Fatal(err)
	}
	rec, again := st.do(http.MethodPost, "/v1/auth/local/login", map[string]any{
		"username": "Alice_HTTP", "password": password, "platform": "android",
	}, "")
	if rec.Code != http.StatusOK || again["firstLogin"] != false {
		t.Fatalf("login after re-enable: status=%d body=%v", rec.Code, again)
	}
}

func TestLocalAuthHTTPInvalidRequests(t *testing.T) {
	st := newLocalHTTPStack(t)
	const password = "12345678"
	cases := []struct {
		name   string
		path   string
		body   any
		secret string
	}{
		{"register malformed json", "/v1/auth/local/register", `{"username":`, ""},
		{"register unknown field", "/v1/auth/local/register", map[string]any{
			"username": "ab", "password": password, "platform": "web", "extra": true,
		}, ""},
		{"register short password", "/v1/auth/local/register", map[string]any{
			"username": "ab", "password": "short", "platform": "web",
		}, "short"},
		{"register bad username", "/v1/auth/local/register", map[string]any{
			"username": "bad name", "password": password, "platform": "web",
		}, ""},
		{"register bad platform", "/v1/auth/local/register", map[string]any{
			"username": "ab", "password": password, "platform": "wechat",
		}, ""},
		{"register empty body", "/v1/auth/local/register", "", ""},
		{"login malformed json", "/v1/auth/local/login", `not json`, ""},
		{"login wrong field types", "/v1/auth/local/login", `{"username":"ab","password":12345678,"platform":"web"}`, ""},
		{"login missing fields", "/v1/auth/local/login", map[string]any{}, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec, out := st.do(http.MethodPost, tc.path, tc.body, "")
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, body = %v, want 400", rec.Code, out)
			}
			if out["code"] != "AUTH_006" {
				t.Fatalf("code = %v, want AUTH_006", out["code"])
			}
			if msg, _ := out["message"].(string); msg == "" {
				t.Fatal("error envelope must contain message")
			}
			if tid, _ := out["traceId"].(string); tid == "" || tid != rec.Header().Get("X-Trace-Id") {
				t.Fatalf("traceId = %q, header = %q", out["traceId"], rec.Header().Get("X-Trace-Id"))
			}
			if len(out) != 3 {
				t.Fatalf("error envelope keys = %v, want code/message/traceId", out)
			}
			if tc.secret != "" && strings.Contains(rec.Body.String(), tc.secret) {
				t.Fatal("error response must not echo request secrets")
			}
			if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
				t.Fatal("error responses must also carry CORS header")
			}
		})
	}
	// 无效输入不应占用用户名或创建档案：此前被拒绝的 "ab" 现在可以正常注册。
	rec, out := st.do(http.MethodPost, "/v1/auth/local/register", map[string]any{
		"username": "ab", "password": password, "platform": "web",
	}, "")
	if rec.Code != http.StatusOK || out["firstLogin"] != true {
		t.Fatalf("valid register after rejected attempts: status=%d body=%v", rec.Code, out)
	}
}

func TestLocalAuthHTTPCORSPreflight(t *testing.T) {
	st := newLocalHTTPStack(t)
	req := httptest.NewRequest(http.MethodOptions, "/v1/auth/local/login", nil)
	req.Header.Set("Origin", "https://web.example.test")
	req.Header.Set("Access-Control-Request-Method", "POST")
	req.Header.Set("Access-Control-Request-Headers", "authorization,content-type,idempotency-key")
	rec := httptest.NewRecorder()
	st.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("preflight status = %d, want 204", rec.Code)
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("preflight body must be empty, got %q", rec.Body.String())
	}
	want := map[string]string{
		"Access-Control-Allow-Origin":   "*",
		"Access-Control-Allow-Headers":  "Authorization, Content-Type, Idempotency-Key",
		"Access-Control-Allow-Methods":  "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		"Access-Control-Max-Age":        "600",
		"Access-Control-Expose-Headers": "Retry-After, X-Trace-Id",
	}
	for key, value := range want {
		if got := rec.Header().Get(key); got != value {
			t.Errorf("%s = %q, want %q", key, got, value)
		}
	}
	if got := rec.Header().Get("Access-Control-Allow-Credentials"); got != "" {
		t.Errorf("Access-Control-Allow-Credentials = %q, must be unset (no cookie credentials)", got)
	}

	// 实际错误响应同样携带 CORS 头（浏览器可读取 AUTH_006 包络）。
	rec, out := st.do(http.MethodPost, "/v1/auth/local/login", map[string]any{
		"username": "nobody", "password": "whatever-password", "platform": "web",
	}, "")
	if rec.Code != http.StatusBadRequest || out["code"] != "AUTH_006" {
		t.Fatalf("unknown user login: status=%d body=%v", rec.Code, out)
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Fatal("error response must include Access-Control-Allow-Origin")
	}
}

func TestLocalAuthHTTPRateLimited(t *testing.T) {
	st := newLocalHTTPStack(t)
	st.localSvc.LoginLimiter = ratelimit.New(2, time.Minute)
	const password = "http-password-123"
	rec, out := st.do(http.MethodPost, "/v1/auth/local/register", map[string]any{
		"username": "rate_http", "password": password, "platform": "web",
	}, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("register: status=%d body=%v", rec.Code, out)
	}
	for i := 0; i < 2; i++ {
		rec, out = st.do(http.MethodPost, "/v1/auth/local/login", map[string]any{
			"username": "rate_http", "password": "wrong-password-9", "platform": "web",
		}, "")
		if rec.Code != http.StatusBadRequest || out["code"] != "AUTH_006" {
			t.Fatalf("failed login %d: status=%d body=%v", i, rec.Code, out)
		}
	}
	rec, out = st.do(http.MethodPost, "/v1/auth/local/login", map[string]any{
		"username": "rate_http", "password": password, "platform": "web",
	}, "")
	if rec.Code != http.StatusTooManyRequests || out["code"] != "AUTH_007" {
		t.Fatalf("rate limited login: status=%d body=%v, want 429 AUTH_007", rec.Code, out)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatal("AUTH_007 response must set Retry-After")
	}
	if _, hasToken := out["sessionToken"]; hasToken {
		t.Fatal("rate limited login must not issue a session token")
	}
	if tid, _ := out["traceId"].(string); tid == "" {
		t.Fatal("AUTH_007 envelope must contain traceId")
	}
}
