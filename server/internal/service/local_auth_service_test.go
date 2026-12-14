package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"ict/server/internal/adapter/store/filestore"
	"ict/server/internal/domain"
	"ict/server/internal/platform/apperr"
	"ict/server/internal/platform/logx"
	"ict/server/internal/platform/ratelimit"
)

// localMemStore 是本地账号测试用的内存仓储（同时实现 UserRepository 与
// LocalCredentialRepository），分配稳定的递增 userId，并可注入内部错误。
type localMemStore struct {
	mu       sync.Mutex
	seq      int
	users    map[string]domain.UserProfile
	openIDs  map[string]string
	creds    map[string]domain.LocalCredential
	profiles []string // 最近 UpdateProfile 调用记录："userID|displayName|avatarURL"

	findCredErr   error
	createCredErr error
	upsertErr     error
	findUserErr   error
}

func newLocalMemStore() *localMemStore {
	return &localMemStore{
		users:   map[string]domain.UserProfile{},
		openIDs: map[string]string{},
		creds:   map[string]domain.LocalCredential{},
	}
}

func (m *localMemStore) FindByID(_ context.Context, userID string) (domain.UserProfile, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.findUserErr != nil {
		return domain.UserProfile{}, false, m.findUserErr
	}
	p, ok := m.users[userID]
	return p, ok, nil
}

func (m *localMemStore) FindByOpenID(_ context.Context, openID string) (domain.UserProfile, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id, ok := m.openIDs[openID]
	if !ok {
		return domain.UserProfile{}, false, nil
	}
	p, ok := m.users[id]
	return p, ok, nil
}

func (m *localMemStore) UpsertByOpenID(_ context.Context, openID, unionID string, now time.Time) (domain.UserProfile, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.upsertErr != nil {
		return domain.UserProfile{}, false, m.upsertErr
	}
	if id, ok := m.openIDs[openID]; ok {
		return m.users[id], false, nil
	}
	m.seq++
	id := fmt.Sprintf("u_local_%d", m.seq)
	p := domain.UserProfile{
		UserID: id, OpenID: openID, UnionID: unionID,
		Status: domain.StatusActive, CreatedAt: now.UTC(), LastLoginAt: now.UTC(),
	}
	m.users[id] = p
	m.openIDs[openID] = id
	return p, true, nil
}

func (m *localMemStore) UpdateProfile(_ context.Context, userID, displayName, avatarURL string, lastLogin time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	p, ok := m.users[userID]
	if !ok {
		return errors.New("profile not found")
	}
	p.DisplayName = displayName
	p.AvatarURL = avatarURL
	p.LastLoginAt = lastLogin.UTC()
	m.users[userID] = p
	m.profiles = append(m.profiles, userID+"|"+displayName+"|"+avatarURL)
	return nil
}

func (m *localMemStore) SetStatus(_ context.Context, userID string, status domain.ProfileStatus) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	p, ok := m.users[userID]
	if !ok {
		return errors.New("profile not found")
	}
	p.Status = status
	m.users[userID] = p
	return nil
}

func (m *localMemStore) CreateLocalCredential(_ context.Context, cred domain.LocalCredential) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.createCredErr != nil {
		return false, m.createCredErr
	}
	if _, ok := m.creds[cred.Username]; ok {
		return false, nil
	}
	m.creds[cred.Username] = cred
	return true, nil
}

func (m *localMemStore) FindLocalCredential(_ context.Context, username string) (domain.LocalCredential, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.findCredErr != nil {
		return domain.LocalCredential{}, false, m.findCredErr
	}
	cred, ok := m.creds[username]
	return cred, ok, nil
}

func (m *localMemStore) userCount() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.users)
}

func (m *localMemStore) credCount() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.creds)
}

type localAuthFixture struct {
	svc      *LocalAuthService
	store    *localMemStore
	sessions *fakeSessions
	sessSvc  *SessionService
	clock    *fakeClock
	audit    *fakeAudit
}

func newLocalAuthFixture(t *testing.T) *localAuthFixture {
	t.Helper()
	return newLocalAuthFixtureWithStore(t, newLocalMemStore())
}

func newLocalAuthFixtureWithStore(t *testing.T, store *localMemStore) *localAuthFixture {
	t.Helper()
	sessions := newFakeSessions()
	clock := &fakeClock{t: time.Date(2026, 12, 15, 8, 0, 0, 0, time.UTC)}
	sessSvc := &SessionService{
		Sessions: sessions, Users: store, Clock: clock,
		TTL: 24 * time.Hour, MaxAbsolute: 168 * time.Hour, RenewRatio: 0.2,
		Pepper: []byte("test-pepper-0123456789"),
	}
	audit := &fakeAudit{}
	svc := &LocalAuthService{
		Users: store, Credentials: store, Sessions: sessSvc, Audit: audit, Clock: clock,
		Logger:          logx.New(discard{}, "error"),
		LoginLimiter:    ratelimit.New(10, time.Minute),
		RegisterLimiter: ratelimit.New(30, time.Minute),
	}
	return &localAuthFixture{svc: svc, store: store, sessions: sessions, sessSvc: sessSvc, clock: clock, audit: audit}
}

func localReg(name, password, platform, ip string) LocalRegisterInput {
	return LocalRegisterInput{
		Username: name, Password: password, Platform: platform, ClientVersion: "1.0.0", RemoteIP: ip,
	}
}

func localLogin(name, password, platform, ip string) LocalLoginInput {
	return LocalLoginInput{Username: name, Password: password, Platform: platform, RemoteIP: ip}
}

func assertAuthCode(t *testing.T, err error, want apperr.Code) {
	t.Helper()
	if apperr.Normalize(err) != want {
		t.Fatalf("want %s, got %v", want, err)
	}
}

func TestLocalRegisterSuccess(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	const password = "correct-horse-1"
	out, err := fx.svc.Register(ctx, localReg("  Alice_01  ", password, "android", "198.51.100.10"))
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	if !out.FirstLogin {
		t.Fatal("register must return firstLogin=true")
	}
	if out.User.UserID == "" || out.User.DisplayName != "Alice_01" || out.User.AvatarURL != "" {
		t.Fatalf("unexpected user: %+v", out.User)
	}
	if out.User.OpenID != domain.LocalOpenID("alice_01") {
		t.Fatalf("openId = %q, want derived local openId", out.User.OpenID)
	}
	if out.User.Status != domain.StatusActive {
		t.Fatalf("status = %q, want active", out.User.Status)
	}
	if !ValidTokenFormat(out.SessionToken) {
		t.Fatalf("invalid session token: %q", out.SessionToken)
	}
	if want := fx.clock.t.Add(24 * time.Hour); !out.ExpiresAt.Equal(want) {
		t.Fatalf("expiresAt = %v, want %v", out.ExpiresAt, want)
	}
	if got := out.ExpiresAt.UTC().Format(time.RFC3339); got != fx.clock.t.Add(24*time.Hour).Format(time.RFC3339) {
		t.Fatalf("expiresAt RFC3339 = %q", got)
	}

	cred, found, err := fx.store.FindLocalCredential(ctx, "alice_01")
	if err != nil || !found {
		t.Fatalf("credential not stored: found=%v err=%v", found, err)
	}
	if cred.UserID != out.User.UserID || cred.Username != "alice_01" {
		t.Fatalf("credential = %+v", cred)
	}
	if cred.PasswordHash == password || strings.Contains(cred.PasswordHash, password) {
		t.Fatal("credential must not store plaintext password")
	}
	if !strings.HasPrefix(cred.PasswordHash, "pbkdf2-sha256$120000$") {
		t.Fatalf("unexpected hash encoding: %q", cred.PasswordHash)
	}
	if !verifyLocalPassword(password, cred.PasswordHash) {
		t.Fatal("stored hash must verify the password")
	}
	if _, rawUppercase := fx.store.creds["Alice_01"]; rawUppercase {
		t.Fatal("credentials must be keyed by normalized username")
	}

	profile, ok := fx.store.users[out.User.UserID]
	if !ok || profile.DisplayName != "Alice_01" || profile.AvatarURL != "" {
		t.Fatalf("stored profile = %+v ok=%v", profile, ok)
	}
	if !profile.LastLoginAt.Equal(fx.clock.t) {
		t.Fatalf("lastLoginAt = %v, want %v", profile.LastLoginAt, fx.clock.t)
	}
	rawProfile, _ := json.Marshal(profile)
	if strings.Contains(strings.ToLower(string(rawProfile)), "password") || strings.Contains(string(rawProfile), password) {
		t.Fatalf("user profile must not contain password data: %s", rawProfile)
	}

	sess, validatedProfile, err := fx.sessSvc.Validate(ctx, out.SessionToken)
	if err != nil {
		t.Fatalf("validate issued session: %v", err)
	}
	if sess.UserID != out.User.UserID || sess.Platform != domain.PlatformAndroid {
		t.Fatalf("session = %+v", sess)
	}
	if validatedProfile.DisplayName != "Alice_01" {
		t.Fatalf("validated profile = %+v", validatedProfile)
	}
	if len(fx.sessions.items) != 1 {
		t.Fatalf("session count = %d, want 1", len(fx.sessions.items))
	}
	if fx.audit.Count() == 0 {
		t.Fatal("successful registration should emit an audit event")
	}
}

func TestLocalRegisterDuplicateUsernameCaseInsensitive(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	out, err := fx.svc.Register(ctx, localReg("Alice", "first-password-1", "android", "198.51.100.11"))
	if err != nil {
		t.Fatalf("first register: %v", err)
	}
	_, err = fx.svc.Register(ctx, localReg("  aLiCe  ", "second-password-2", "web", "198.51.100.12"))
	assertAuthCode(t, err, apperr.Auth006)
	if fx.store.userCount() != 1 || fx.store.credCount() != 1 {
		t.Fatalf("duplicate must not create extra records: users=%d creds=%d", fx.store.userCount(), fx.store.credCount())
	}
	if len(fx.sessions.items) != 1 {
		t.Fatalf("duplicate must not issue a session: %d", len(fx.sessions.items))
	}

	// 原密码仍可登录；第二次注册使用的密码不能生效，且账号未被覆盖。
	out2, err := fx.svc.Login(ctx, localLogin("ALICE", "first-password-1", "web", "198.51.100.13"))
	if err != nil {
		t.Fatalf("login with original password: %v", err)
	}
	if out2.User.UserID != out.User.UserID || out2.FirstLogin {
		t.Fatalf("login after duplicate = %+v", out2)
	}
	_, err = fx.svc.Login(ctx, localLogin("alice", "second-password-2", "web", "198.51.100.14"))
	assertAuthCode(t, err, apperr.Auth006)
}

func TestLocalRegisterUnicodeUsernames(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	const name = "学习小组_01"
	const password = "学习密码1234"
	out, err := fx.svc.Register(ctx, localReg("  "+name+"  ", password, "windows", "198.51.100.15"))
	if err != nil {
		t.Fatalf("register unicode username: %v", err)
	}
	if out.User.DisplayName != name {
		t.Fatalf("displayName = %q, want %q", out.User.DisplayName, name)
	}
	if out.User.OpenID != domain.LocalOpenID(name) {
		t.Fatalf("openId = %q", out.User.OpenID)
	}
	if _, err := fx.svc.Login(ctx, localLogin(name, password, "windows", "198.51.100.16")); err != nil {
		t.Fatalf("login unicode username: %v", err)
	}
	_, err = fx.svc.Register(ctx, localReg(name, "another-password-3", "windows", "198.51.100.17"))
	assertAuthCode(t, err, apperr.Auth006)
}

func TestLocalUsernameASCIICaseFoldingKeepsDisplayNameAndUnicodeCase(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	out, err := fx.svc.Register(ctx, localReg("小明Alice", "correct-horse-1", "android", "198.51.100.18"))
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	if out.User.DisplayName != "小明Alice" {
		t.Fatalf("displayName = %q, want trimmed original", out.User.DisplayName)
	}
	if _, found, _ := fx.store.FindLocalCredential(ctx, "小明alice"); !found {
		t.Fatal("ASCII letters in mixed Unicode username must be lowercased for uniqueness")
	}
	// 登录时 ASCII 大小写不敏感，返回的展示名仍是注册时的原始大小写。
	loginOut, err := fx.svc.Login(ctx, localLogin("小明ALICE", "correct-horse-1", "android", "198.51.100.19"))
	if err != nil {
		t.Fatalf("login case-insensitive ASCII: %v", err)
	}
	if loginOut.User.DisplayName != "小明Alice" {
		t.Fatalf("login displayName = %q", loginOut.User.DisplayName)
	}
	_, err = fx.svc.Register(ctx, localReg("小明alice", "another-password-3", "android", "198.51.100.20"))
	assertAuthCode(t, err, apperr.Auth006)
}

func TestLocalRegisterInvalidInput(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	longName := strings.Repeat("a", 25)
	longPass := strings.Repeat("x", 65)
	cases := []struct {
		name string
		in   LocalRegisterInput
	}{
		{"empty username", localReg("", "correct-horse-1", "android", "198.51.100.30")},
		{"whitespace username", localReg("   ", "correct-horse-1", "android", "198.51.100.30")},
		{"one rune username", localReg("a", "correct-horse-1", "android", "198.51.100.30")},
		{"25 runes username", localReg(longName, "correct-horse-1", "android", "198.51.100.30")},
		{"internal space", localReg("bad name", "correct-horse-1", "android", "198.51.100.30")},
		{"colon", localReg("bad:name", "correct-horse-1", "android", "198.51.100.30")},
		{"slash", localReg("bad/name", "correct-horse-1", "android", "198.51.100.30")},
		{"at sign", localReg("bad@name", "correct-horse-1", "android", "198.51.100.30")},
		{"control char", localReg("bad\x01name", "correct-horse-1", "android", "198.51.100.30")},
		{"emoji", localReg("😀😀", "correct-horse-1", "android", "198.51.100.30")},
		{"short password", localReg("validname", "1234567", "android", "198.51.100.30")},
		{"empty password", localReg("validname", "", "android", "198.51.100.30")},
		{"long password", localReg("validname", longPass, "android", "198.51.100.30")},
		{"empty platform", localReg("validname", "correct-horse-1", "", "198.51.100.30")},
		{"uppercase platform", localReg("validname", "correct-horse-1", "ANDROID", "198.51.100.30")},
		{"wechat platform", localReg("validname", "correct-horse-1", "wechat", "198.51.100.30")},
		{"unknown platform", localReg("validname", "correct-horse-1", "linux", "198.51.100.30")},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := fx.svc.Register(ctx, tc.in)
			assertAuthCode(t, err, apperr.Auth006)
		})
	}
	if fx.store.userCount() != 0 || fx.store.credCount() != 0 || len(fx.sessions.items) != 0 {
		t.Fatalf("invalid input must not create records: users=%d creds=%d sessions=%d",
			fx.store.userCount(), fx.store.credCount(), len(fx.sessions.items))
	}
}

func TestLocalRegisterBoundaryInputsAccepted(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	cases := []struct {
		name     string
		username string
		password string
	}{
		{"min username", "ab", "12345678"},
		{"max username", strings.Repeat("a", 24), "12345678"},
		{"allowed punctuation", "a_b-c.d", "12345678"},
		{"max password 64", "maxpass", strings.Repeat("x", 64)},
		{"unicode 8 runes password", "unicodepw", "密码密码密码密码"},
	}
	for i, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			ip := fmt.Sprintf("198.51.100.%d", 40+i)
			if _, err := fx.svc.Register(ctx, localReg(tc.username, tc.password, "web", ip)); err != nil {
				t.Fatalf("register: %v", err)
			}
			if _, err := fx.svc.Login(ctx, localLogin(tc.username, tc.password, "web", ip)); err != nil {
				t.Fatalf("login: %v", err)
			}
		})
	}
}

func TestLocalLoginSuccessUpdatesLastLogin(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	const password = "correct-horse-1"
	reg, err := fx.svc.Register(ctx, localReg("Alice_01", password, "android", "198.51.100.50"))
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	fx.clock.advance(2 * time.Hour)
	out, err := fx.svc.Login(ctx, localLogin("  ALICE_01  ", password, "web", "198.51.100.51"))
	if err != nil {
		t.Fatalf("login: %v", err)
	}
	if out.FirstLogin {
		t.Fatal("login must return firstLogin=false")
	}
	if out.User.UserID != reg.User.UserID {
		t.Fatalf("login userID = %q, want %q", out.User.UserID, reg.User.UserID)
	}
	if out.User.DisplayName != "Alice_01" {
		t.Fatalf("login displayName = %q", out.User.DisplayName)
	}
	if out.SessionToken == reg.SessionToken || !ValidTokenFormat(out.SessionToken) {
		t.Fatal("login must issue a fresh session token")
	}
	if want := fx.clock.t.Add(24 * time.Hour); !out.ExpiresAt.Equal(want) {
		t.Fatalf("expiresAt = %v, want %v", out.ExpiresAt, want)
	}
	sess, profile, err := fx.sessSvc.Validate(ctx, out.SessionToken)
	if err != nil {
		t.Fatalf("validate login session: %v", err)
	}
	if sess.Platform != domain.Platform("web") || sess.UserID != out.User.UserID {
		t.Fatalf("session = %+v", sess)
	}
	if !profile.LastLoginAt.Equal(fx.clock.t) || profile.DisplayName != "Alice_01" {
		t.Fatalf("profile after login = %+v", profile)
	}
	if !fx.store.users[out.User.UserID].LastLoginAt.Equal(fx.clock.t) {
		t.Fatal("LastLoginAt must be persisted through UpdateProfile")
	}
	if len(fx.sessions.items) != 2 {
		t.Fatalf("session count = %d, want 2", len(fx.sessions.items))
	}
	if got := fx.svc.LoginLimiter.Count("local-login|198.51.100.51"); got != 0 {
		t.Fatalf("login limiter count = %d after success, want 0", got)
	}
}

func TestLocalLoginPlatforms(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	const password = "correct-horse-1"
	if _, err := fx.svc.Register(ctx, localReg("platform_user", password, "android", "198.51.100.60")); err != nil {
		t.Fatalf("register: %v", err)
	}
	cases := []struct {
		input    string
		platform domain.Platform
	}{
		{"android", domain.PlatformAndroid},
		{"ios", domain.PlatformIOS},
		{"windows", domain.PlatformWindows},
		{"web", domain.Platform("web")},
	}
	for i, tc := range cases {
		out, err := fx.svc.Login(ctx, localLogin("platform_user", password, tc.input, fmt.Sprintf("198.51.100.%d", 61+i)))
		if err != nil {
			t.Fatalf("login platform %q: %v", tc.input, err)
		}
		sess, _, err := fx.sessSvc.Validate(ctx, out.SessionToken)
		if err != nil {
			t.Fatalf("validate platform %q: %v", tc.input, err)
		}
		if sess.Platform != tc.platform {
			t.Fatalf("session platform for %q = %q, want %q", tc.input, sess.Platform, tc.platform)
		}
	}
	if len(fx.sessions.items) != 5 {
		t.Fatalf("session count = %d, want 5 (register + 4 logins)", len(fx.sessions.items))
	}
	// 本地账号接受 web，但不应改变既有平台解析规则。
	if _, ok := domain.ParsePlatform("web"); ok {
		t.Fatal("domain.ParsePlatform must keep rejecting web")
	}
}

func TestLocalLoginInvalidInput(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	cases := []struct {
		name string
		in   LocalLoginInput
	}{
		{"empty username", localLogin("", "correct-horse-1", "web", "198.51.100.70")},
		{"invalid username", localLogin("bad name", "correct-horse-1", "web", "198.51.100.70")},
		{"empty password", localLogin("validname", "", "web", "198.51.100.70")},
		{"too long password", localLogin("validname", strings.Repeat("x", 65), "web", "198.51.100.70")},
		{"empty platform", localLogin("validname", "correct-horse-1", "", "198.51.100.70")},
		{"wechat platform", localLogin("validname", "correct-horse-1", "wechat", "198.51.100.70")},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := fx.svc.Login(ctx, tc.in)
			assertAuthCode(t, err, apperr.Auth006)
		})
	}
	if len(fx.sessions.items) != 0 {
		t.Fatal("invalid login input must not issue a session")
	}
}

func TestLocalLoginWrongPasswordAndUnknownUser(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	reg, err := fx.svc.Register(ctx, localReg("Alice", "correct-horse-1", "android", "198.51.100.80"))
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	before := fx.store.users[reg.User.UserID]

	_, err = fx.svc.Login(ctx, localLogin("alice", "wrong-password-1", "web", "198.51.100.81"))
	assertAuthCode(t, err, apperr.Auth006)
	_, err = fx.svc.Login(ctx, localLogin("nobody", "whatever-password", "web", "198.51.100.82"))
	assertAuthCode(t, err, apperr.Auth006)
	// 短密码同样按凭据错误处理（AUTH_006），而不是输入校验绕过限流。
	_, err = fx.svc.Login(ctx, localLogin("alice", "short", "web", "198.51.100.83"))
	assertAuthCode(t, err, apperr.Auth006)

	if len(fx.sessions.items) != 1 {
		t.Fatalf("failed logins must not issue sessions: %d", len(fx.sessions.items))
	}
	if after := fx.store.users[reg.User.UserID]; !after.LastLoginAt.Equal(before.LastLoginAt) {
		t.Fatal("failed login must not update LastLoginAt")
	}
	if fx.svc.LoginLimiter.Count("local-login|198.51.100.81") != 1 ||
		fx.svc.LoginLimiter.Count("local-login|198.51.100.82") != 1 ||
		fx.svc.LoginLimiter.Count("local-login|198.51.100.83") != 1 {
		t.Fatal("each failed credential check must count toward the login limiter")
	}
	failedAudits := 0
	for _, ev := range fx.audit.events {
		if ev.Type == domain.EventLoginFailure && ev.ErrorCode == string(apperr.Auth006) {
			failedAudits++
		}
	}
	if failedAudits != 3 {
		t.Fatalf("failure audit count = %d, want 3", failedAudits)
	}
}

func TestLocalLoginDisabledAccount(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	reg, err := fx.svc.Register(ctx, localReg("disabled_user", "correct-horse-1", "android", "198.51.100.90"))
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	if err := fx.store.SetStatus(ctx, reg.User.UserID, domain.StatusDisabled); err != nil {
		t.Fatal(err)
	}
	// 密码错误仍返回 AUTH_006，不向未持有密码者泄漏账号状态。
	_, err = fx.svc.Login(ctx, localLogin("disabled_user", "wrong-password-1", "web", "198.51.100.91"))
	assertAuthCode(t, err, apperr.Auth006)
	// 密码正确但账号禁用：AUTH_010，且不签发新会话。
	_, err = fx.svc.Login(ctx, localLogin("disabled_user", "correct-horse-1", "web", "198.51.100.92"))
	assertAuthCode(t, err, apperr.Auth010)
	if len(fx.sessions.items) != 1 {
		t.Fatalf("disabled account login must not issue a session: %d", len(fx.sessions.items))
	}
	// 既有会话也随档案禁用而失效（SessionService.Validate 语义）。
	if _, _, err := fx.sessSvc.Validate(ctx, reg.SessionToken); apperr.Normalize(err) != apperr.Auth010 {
		t.Fatalf("existing session on disabled account: want AUTH_010, got %v", err)
	}
	if err := fx.store.SetStatus(ctx, reg.User.UserID, domain.StatusActive); err != nil {
		t.Fatal(err)
	}
	out, err := fx.svc.Login(ctx, localLogin("disabled_user", "correct-horse-1", "web", "198.51.100.93"))
	if err != nil {
		t.Fatalf("login after re-enable: %v", err)
	}
	if out.FirstLogin {
		t.Fatal("re-enabled login must not be firstLogin")
	}
}

func TestLocalLoginRateLimitedPerIP(t *testing.T) {
	fx := newLocalAuthFixture(t)
	fx.svc.LoginLimiter = ratelimit.New(3, time.Minute)
	ctx := context.Background()
	const password = "correct-horse-1"
	if _, err := fx.svc.Register(ctx, localReg("rate_user", password, "android", "203.0.113.10")); err != nil {
		t.Fatalf("register: %v", err)
	}

	for i := 0; i < 3; i++ {
		_, err := fx.svc.Login(ctx, localLogin("rate_user", "wrong-password-1", "web", "203.0.113.10"))
		assertAuthCode(t, err, apperr.Auth006)
	}
	_, err := fx.svc.Login(ctx, localLogin("rate_user", password, "web", "203.0.113.10"))
	assertAuthCode(t, err, apperr.Auth007)
	if retry := RetryAfter(err); retry < 1 || retry > 60 {
		t.Fatalf("RetryAfter = %d, want 1..60", retry)
	}
	if len(fx.sessions.items) != 1 {
		t.Fatalf("rate limited login must not issue a session: %d", len(fx.sessions.items))
	}

	// 其他 IP 不受影响。
	if _, err := fx.svc.Login(ctx, localLogin("rate_user", password, "web", "203.0.113.11")); err != nil {
		t.Fatalf("login from another IP: %v", err)
	}

	// 成功登录清零该 IP 的失败计数：2 次失败 + 1 次成功后，仍有完整失败额度。
	const ip = "203.0.113.12"
	for i := 0; i < 2; i++ {
		_, err := fx.svc.Login(ctx, localLogin("rate_user", "wrong-password-1", "web", ip))
		assertAuthCode(t, err, apperr.Auth006)
	}
	if _, err := fx.svc.Login(ctx, localLogin("rate_user", password, "web", ip)); err != nil {
		t.Fatalf("login before reaching limit: %v", err)
	}
	if got := fx.svc.LoginLimiter.Count("local-login|" + ip); got != 0 {
		t.Fatalf("limiter count after success = %d, want 0", got)
	}
	_, err = fx.svc.Login(ctx, localLogin("rate_user", "wrong-password-1", "web", ip))
	assertAuthCode(t, err, apperr.Auth006) // 仍被放行，说明额度已重置
}

func TestLocalRegisterRateLimitedPerIP(t *testing.T) {
	fx := newLocalAuthFixture(t)
	fx.svc.RegisterLimiter = ratelimit.New(2, time.Minute)
	ctx := context.Background()
	if _, err := fx.svc.Register(ctx, localReg("reg_user_1", "correct-horse-1", "web", "203.0.113.20")); err != nil {
		t.Fatalf("register 1: %v", err)
	}
	if _, err := fx.svc.Register(ctx, localReg("reg_user_2", "correct-horse-1", "web", "203.0.113.20")); err != nil {
		t.Fatalf("register 2: %v", err)
	}
	_, err := fx.svc.Register(ctx, localReg("reg_user_3", "correct-horse-1", "web", "203.0.113.20"))
	assertAuthCode(t, err, apperr.Auth007)
	if retry := RetryAfter(err); retry < 1 || retry > 60 {
		t.Fatalf("RetryAfter = %d, want 1..60", retry)
	}
	// 被限流的注册不建档案、不发会话，且不消耗 PBKDF2 之外的资源。
	if fx.store.userCount() != 2 || len(fx.sessions.items) != 2 {
		t.Fatalf("rate limited register created state: users=%d sessions=%d", fx.store.userCount(), len(fx.sessions.items))
	}
	// 其他 IP 不受影响。
	if _, err := fx.svc.Register(ctx, localReg("reg_user_4", "correct-horse-1", "web", "203.0.113.21")); err != nil {
		t.Fatalf("register from another IP: %v", err)
	}
}

func TestLocalPasswordsAreSaltedAndNotPlaintext(t *testing.T) {
	fx := newLocalAuthFixture(t)
	ctx := context.Background()
	const password = "shared-password-9"
	outA, err := fx.svc.Register(ctx, localReg("salt_a", password, "web", "198.51.100.100"))
	if err != nil {
		t.Fatalf("register a: %v", err)
	}
	outB, err := fx.svc.Register(ctx, localReg("salt_b", password, "web", "198.51.100.101"))
	if err != nil {
		t.Fatalf("register b: %v", err)
	}
	credA := fx.store.creds["salt_a"]
	credB := fx.store.creds["salt_b"]
	if credA.PasswordHash == credB.PasswordHash {
		t.Fatal("same password for different users must produce different hashes (per-user salt)")
	}
	if !verifyLocalPassword(password, credA.PasswordHash) || !verifyLocalPassword(password, credB.PasswordHash) {
		t.Fatal("both hashes must verify the shared password")
	}
	rawUsers, _ := json.Marshal(fx.store.users)
	rawCreds, _ := json.Marshal(fx.store.creds)
	combined := string(rawUsers) + string(rawCreds)
	if strings.Contains(combined, password) {
		t.Fatal("plaintext password must not appear in persisted user/credential records")
	}
	if !strings.Contains(string(rawCreds), "pbkdf2-sha256$") {
		t.Fatal("credential records must contain the PBKDF2 hash, not plaintext")
	}
	// 返回给上层的 user 对象也不含密码/哈希字段（JSON 与字段名双重检查）。
	for _, out := range []LocalAuthOutput{outA, outB} {
		raw, _ := json.Marshal(out.User)
		if strings.Contains(strings.ToLower(string(raw)), "password") || strings.Contains(string(raw), "pbkdf2") {
			t.Fatalf("user profile JSON leaks credential data: %s", raw)
		}
	}
}

func TestLocalAuthInternalErrorsMapToAuth014(t *testing.T) {
	ctx := context.Background()
	boom := errors.New("storage unavailable")

	t.Run("credential lookup on register", func(t *testing.T) {
		fx := newLocalAuthFixture(t)
		fx.store.findCredErr = boom
		_, err := fx.svc.Register(ctx, localReg("alice", "correct-horse-1", "web", "198.51.100.110"))
		assertAuthCode(t, err, apperr.Auth014)
		if len(fx.sessions.items) != 0 {
			t.Fatal("internal error must not issue a session")
		}
	})
	t.Run("profile upsert on register", func(t *testing.T) {
		fx := newLocalAuthFixture(t)
		fx.store.upsertErr = boom
		_, err := fx.svc.Register(ctx, localReg("alice", "correct-horse-1", "web", "198.51.100.111"))
		assertAuthCode(t, err, apperr.Auth014)
		if len(fx.sessions.items) != 0 {
			t.Fatal("internal error must not issue a session")
		}
	})
	t.Run("credential create on register", func(t *testing.T) {
		fx := newLocalAuthFixture(t)
		fx.store.createCredErr = boom
		_, err := fx.svc.Register(ctx, localReg("alice", "correct-horse-1", "web", "198.51.100.112"))
		assertAuthCode(t, err, apperr.Auth014)
		if len(fx.sessions.items) != 0 || fx.store.credCount() != 0 {
			t.Fatal("internal error must not leave credentials or sessions")
		}
	})
	t.Run("credential lookup on login", func(t *testing.T) {
		fx := newLocalAuthFixture(t)
		if _, err := fx.svc.Register(ctx, localReg("alice", "correct-horse-1", "web", "198.51.100.113")); err != nil {
			t.Fatal(err)
		}
		fx.store.findCredErr = boom
		_, err := fx.svc.Login(ctx, localLogin("alice", "correct-horse-1", "web", "198.51.100.114"))
		assertAuthCode(t, err, apperr.Auth014)
		if len(fx.sessions.items) != 1 {
			t.Fatalf("internal error must not issue a session: %d", len(fx.sessions.items))
		}
	})
	t.Run("profile lookup on login", func(t *testing.T) {
		fx := newLocalAuthFixture(t)
		if _, err := fx.svc.Register(ctx, localReg("alice", "correct-horse-1", "web", "198.51.100.115")); err != nil {
			t.Fatal(err)
		}
		fx.store.findUserErr = boom
		_, err := fx.svc.Login(ctx, localLogin("alice", "correct-horse-1", "web", "198.51.100.116"))
		assertAuthCode(t, err, apperr.Auth014)
		if len(fx.sessions.items) != 1 {
			t.Fatalf("internal error must not issue a session: %d", len(fx.sessions.items))
		}
	})
}

// TestLocalAuthWorksWithLegacyAuthFile 验证旧 auth.json（无 localCredentials 字段）可平滑升级：
// 旧用户/旧会话保留，本地账号凭据在同一文件中持久化，重启（重新打开）后可登录，
// 且明文密码不落盘。
func TestLocalAuthWorksWithLegacyAuthFile(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	path := filepath.Join(dir, "auth.json")
	legacy := map[string]any{
		"namespace": "real",
		"mode":      "real",
		"users": map[string]any{
			"u_legacy": map[string]any{
				"userId": "u_legacy", "openId": "huawei_openid_1", "displayName": "旧用户",
				"status": "active", "createdAt": "2026-01-01T00:00:00Z", "lastLoginAt": "2026-01-01T00:00:00Z",
			},
		},
		"openIds":  map[string]any{"huawei_openid_1": "u_legacy"},
		"sessions": map[string]any{},
		"codes":    map[string]any{},
		"events":   []any{},
	}
	raw, err := json.MarshalIndent(legacy, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, raw, 0o600); err != nil {
		t.Fatal(err)
	}

	store, err := filestore.OpenWithOptions(path, filestore.Options{Namespace: "real", Mode: "real"})
	if err != nil {
		t.Fatalf("open legacy store: %v", err)
	}
	if _, ok, err := store.FindByID(ctx, "u_legacy"); err != nil || !ok {
		t.Fatalf("legacy user missing after open: ok=%v err=%v", ok, err)
	}
	if _, found, err := store.FindLocalCredential(ctx, "legacyuser"); err != nil || found {
		t.Fatalf("legacy file should have no local credentials: found=%v err=%v", found, err)
	}

	clock := &fakeClock{t: time.Date(2026, 12, 15, 9, 0, 0, 0, time.UTC)}
	newService := func(s *filestore.Store) (*LocalAuthService, *SessionService) {
		sessSvc := &SessionService{
			Sessions: s, Users: s, Clock: clock,
			TTL: 24 * time.Hour, MaxAbsolute: 168 * time.Hour, RenewRatio: 0.2,
			Pepper: []byte("test-pepper-0123456789"),
		}
		svc := &LocalAuthService{
			Users: s, Credentials: s, Sessions: sessSvc, Audit: &fakeAudit{}, Clock: clock,
			Logger:          logx.New(discard{}, "error"),
			LoginLimiter:    ratelimit.New(10, time.Minute),
			RegisterLimiter: ratelimit.New(30, time.Minute),
		}
		return svc, sessSvc
	}

	svc, sessSvc := newService(store)
	const password = "legacy-pass-123"
	reg, err := svc.Register(ctx, localReg("LegacyUser", password, "web", "198.51.100.130"))
	if err != nil {
		t.Fatalf("register on legacy store: %v", err)
	}
	if reg.User.UserID == "u_legacy" {
		t.Fatal("local account must not reuse the legacy Huawei user")
	}
	if reg.User.OpenID != domain.LocalOpenID("legacyuser") {
		t.Fatalf("local openId = %q", reg.User.OpenID)
	}

	// 文件内容：旧用户仍在、命名空间未变、无明文密码、凭据已写入同一文件。
	onDisk, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	disk := string(onDisk)
	if strings.Contains(disk, password) {
		t.Fatal("plaintext password must not be written to auth.json")
	}
	if !strings.Contains(disk, `"localCredentials"`) || !strings.Contains(disk, `"pbkdf2-sha256$`) {
		t.Fatal("credential record must be persisted in auth.json")
	}
	if !strings.Contains(disk, `"u_legacy"`) || !strings.Contains(disk, `"namespace": "real"`) || !strings.Contains(disk, `"mode": "real"`) {
		t.Fatal("legacy user or header must be preserved in auth.json")
	}

	// 模拟重启：重新打开文件，重新构造服务，验证本地账号可以登录、旧用户仍可读。
	reopened, err := filestore.OpenWithOptions(path, filestore.Options{Namespace: "real", Mode: "real"})
	if err != nil {
		t.Fatalf("reopen store: %v", err)
	}
	if reopened.Namespace() != "real" || reopened.Mode() != "real" {
		t.Fatalf("header changed after local credential write: %s/%s", reopened.Namespace(), reopened.Mode())
	}
	if _, ok, err := reopened.FindByID(ctx, "u_legacy"); err != nil || !ok {
		t.Fatalf("legacy user lost after local account persisted: ok=%v err=%v", ok, err)
	}
	svc2, sessSvc2 := newService(reopened)
	loginOut, err := svc2.Login(ctx, localLogin(" legacyuser ", password, "web", "198.51.100.131"))
	if err != nil {
		t.Fatalf("login after reopen: %v", err)
	}
	if loginOut.User.UserID != reg.User.UserID || loginOut.User.DisplayName != "LegacyUser" || loginOut.FirstLogin {
		t.Fatalf("login after reopen = %+v", loginOut)
	}
	if _, profile, err := sessSvc2.Validate(ctx, loginOut.SessionToken); err != nil || profile.UserID != reg.User.UserID {
		t.Fatalf("validate session after reopen: profile=%+v err=%v", profile, err)
	}
	// 旧会话服务（重启前签发的 token）在重新打开后的存储上仍然有效。
	if _, _, err := sessSvc.Validate(ctx, reg.SessionToken); err != nil {
		t.Fatalf("registration session should remain valid: %v", err)
	}
}
