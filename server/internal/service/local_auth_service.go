package service

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"ict/server/internal/domain"
	"ict/server/internal/platform/apperr"
	"ict/server/internal/platform/logx"
	"ict/server/internal/platform/ratelimit"
	"ict/server/internal/port"
)

// LocalAuthService 实现自托管本地账号（用户名 + 密码）的注册与登录。
// 它复用 SessionService 签发会话，因此 /v1/auth/session/validate、/v1/auth/me、
// /v1/auth/logout 对本地账号会话无需任何改动即可工作。
//
// 安全约定：明文密码不落盘、不进日志、不进审计事件；用户档案中不含密码哈希。
type LocalAuthService struct {
	Users       port.UserRepository
	Credentials port.LocalCredentialRepository
	Sessions    *SessionService
	Audit       port.AuditSink
	Clock       port.Clock
	Logger      *logx.Logger

	// LoginLimiter 统计每个客户端 IP 的登录失败次数，成功登录后清零。
	LoginLimiter *ratelimit.Limiter
	// RegisterLimiter 以「每次尝试占一个名额」的方式限制每个 IP 的注册频率。
	RegisterLimiter *ratelimit.Limiter
}

// LocalRegisterInput 是注册请求（handler 已做 JSON 解码）。
type LocalRegisterInput struct {
	Username      string
	Password      string
	Platform      string
	ClientVersion string
	RemoteIP      string
}

// LocalLoginInput 是登录请求（handler 已做 JSON 解码）。
type LocalLoginInput struct {
	Username string
	Password string
	Platform string
	RemoteIP string
}

// LocalAuthOutput 与华为/微信登录输出一致，由 handler 复用同一响应结构。
type LocalAuthOutput struct {
	SessionToken string
	ExpiresAt    time.Time
	User         domain.UserProfile
	FirstLogin   bool
}

func (s *LocalAuthService) now() time.Time {
	if s.Clock != nil {
		return s.Clock.Now()
	}
	return time.Now().UTC()
}

// localSessionPlatform 把本地账号 API 的 platform 映射为会话平台。
// "web" 只对本地账号开放（自托管 Web 端）；不改动 domain.ParsePlatform，
// 华为/微信链路的平台白名单语义保持不变。平台值大小写敏感。
func localSessionPlatform(raw string) (domain.Platform, bool) {
	switch raw {
	case string(domain.PlatformAndroid):
		return domain.PlatformAndroid, true
	case string(domain.PlatformIOS):
		return domain.PlatformIOS, true
	case string(domain.PlatformWindows):
		return domain.PlatformWindows, true
	case "web":
		return domain.Platform("web"), true
	}
	return "", false
}

// normalizeLocalUsername 返回归一化用户名与展示名（trim 后的原始大小写）。
func normalizeLocalUsername(raw string) (normalized, displayName string, ok bool) {
	normalized = domain.NormalizeLocalUsername(raw)
	if !domain.ValidLocalUsername(normalized) {
		return "", "", false
	}
	return normalized, strings.TrimSpace(raw), true
}

// Register 创建本地账号并立即签发会话。
// 重复用户名（大小写/首尾空白归一化后同名）返回 AUTH_006。
func (s *LocalAuthService) Register(ctx context.Context, in LocalRegisterInput) (LocalAuthOutput, error) {
	traceID := logx.TraceID(ctx)
	platform, ok := localSessionPlatform(in.Platform)
	if !ok {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, "", in.Platform, "platform_unsupported", traceID, nil)
	}
	normalized, displayName, ok := normalizeLocalUsername(in.Username)
	if !ok {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, "", string(platform), "username_invalid", traceID, nil)
	}
	if !domain.ValidLocalPassword(in.Password) {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, "", string(platform), "password_invalid", traceID, nil)
	}

	regKey := "local-register|" + in.RemoteIP
	if s.RegisterLimiter != nil {
		allowed, retry := s.RegisterLimiter.Allow(regKey)
		if !allowed {
			return LocalAuthOutput{}, rateError(retry)
		}
		// 注册按次数限流：每次获准的尝试都占一个窗口名额（该限流器按失败计数）。
		s.RegisterLimiter.Fail(regKey)
	}

	if existing, found, err := s.Credentials.FindLocalCredential(ctx, normalized); err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, "", string(platform), "credential_lookup_failed", traceID, err)
	} else if found {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, existing.UserID, string(platform), "username_taken", traceID, nil)
	}

	passwordHash, err := hashLocalPassword(in.Password)
	if err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, "", string(platform), "password_hash_failed", traceID, err)
	}

	now := s.now()
	openID := domain.LocalOpenID(normalized)
	profile, created, err := s.Users.UpsertByOpenID(ctx, openID, "", now)
	if err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, "", string(platform), "profile_store_failed", traceID, err)
	}
	if !created {
		// 该 local openId 已有档案：用户名已被占用（含历史档案或并发注册）。
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, profile.UserID, string(platform), "username_taken", traceID, nil)
	}

	cred := domain.LocalCredential{
		Username: normalized, UserID: profile.UserID, PasswordHash: passwordHash,
		CreatedAt: now, UpdatedAt: now,
	}
	inserted, err := s.Credentials.CreateLocalCredential(ctx, cred)
	if err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, profile.UserID, string(platform), "credential_store_failed", traceID, err)
	}
	if !inserted {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, profile.UserID, string(platform), "username_taken", traceID, nil)
	}

	if !profile.Active() {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth010, profile.UserID, string(platform), "account_disabled", traceID, nil)
	}

	// UpsertByOpenID 不接收展示名，建档后用 UpdateProfile 写入 trim 后的原始用户名。
	// 资料更新失败仅降级（与现有登录链路一致），响应仍返回正确展示名。
	if err := s.Users.UpdateProfile(ctx, profile.UserID, displayName, "", now); err != nil {
		s.warn(ctx, "local profile update degraded", "profile_update_degraded", profile.UserID)
	}
	profile.DisplayName = displayName
	profile.AvatarURL = ""
	profile.LastLoginAt = now

	rawToken, session, err := s.Sessions.Issue(ctx, profile.UserID, platform)
	if err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, profile.UserID, string(platform), "session_issue_failed", traceID, err)
	}

	s.audit(domain.EventLoginSuccess, profile.UserID, string(platform), "", traceID)
	s.info(ctx, "local register success", "local_register_success", string(platform), profile.UserID)
	return LocalAuthOutput{
		SessionToken: rawToken, ExpiresAt: session.ExpiresAt,
		User: profile, FirstLogin: true,
	}, nil
}

// Login 校验用户名与密码并签发会话。
// 未知用户名与密码错误统一返回 AUTH_006（未知用户执行假校验以拉平耗时）；
// 密码正确但账号被禁用返回 AUTH_010。
func (s *LocalAuthService) Login(ctx context.Context, in LocalLoginInput) (LocalAuthOutput, error) {
	traceID := logx.TraceID(ctx)
	platform, ok := localSessionPlatform(in.Platform)
	if !ok {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, "", in.Platform, "platform_unsupported", traceID, nil)
	}
	normalized, _, ok := normalizeLocalUsername(in.Username)
	if !ok {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, "", string(platform), "username_invalid", traceID, nil)
	}
	// 登录不套用注册的 8 字符下限（短密码同样算凭据错误并计入限流），
	// 但拒绝空密码与超长输入，避免无意义的 PBKDF2 计算。
	if in.Password == "" || !utf8.ValidString(in.Password) || utf8.RuneCountInString(in.Password) > domain.LocalPasswordMaxLen {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, "", string(platform), "password_invalid", traceID, nil)
	}

	loginKey := "local-login|" + in.RemoteIP
	if s.LoginLimiter != nil {
		allowed, retry := s.LoginLimiter.Allow(loginKey)
		if !allowed {
			return LocalAuthOutput{}, rateError(retry)
		}
	}

	cred, found, err := s.Credentials.FindLocalCredential(ctx, normalized)
	if err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, "", string(platform), "credential_lookup_failed", traceID, err)
	}
	if !found {
		dummyVerifyLocalPassword(in.Password)
		if s.LoginLimiter != nil {
			s.LoginLimiter.Fail(loginKey)
		}
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, "", string(platform), "invalid_credentials", traceID, nil)
	}
	if !verifyLocalPassword(in.Password, cred.PasswordHash) {
		if s.LoginLimiter != nil {
			s.LoginLimiter.Fail(loginKey)
		}
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth006, cred.UserID, string(platform), "invalid_credentials", traceID, nil)
	}

	profile, foundProfile, err := s.Users.FindByID(ctx, cred.UserID)
	if err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, cred.UserID, string(platform), "profile_lookup_failed", traceID, err)
	}
	if !foundProfile || !profile.Active() {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth010, cred.UserID, string(platform), "account_disabled", traceID, nil)
	}

	now := s.now()
	// 只更新 LastLoginAt：沿用现有资料字段，避免覆盖 displayName/avatarUrl。
	if err := s.Users.UpdateProfile(ctx, profile.UserID, profile.DisplayName, profile.AvatarURL, now); err != nil {
		s.warn(ctx, "local profile update degraded", "profile_update_degraded", profile.UserID)
	} else {
		profile.LastLoginAt = now
	}
	if strings.TrimSpace(profile.DisplayName) == "" {
		// 兼容历史/不完整档案：展示名缺失时回退为归一化用户名。
		profile.DisplayName = normalized
	}

	rawToken, session, err := s.Sessions.Issue(ctx, profile.UserID, platform)
	if err != nil {
		return LocalAuthOutput{}, s.fail(ctx, apperr.Auth014, profile.UserID, string(platform), "session_issue_failed", traceID, err)
	}
	if s.LoginLimiter != nil {
		s.LoginLimiter.Reset(loginKey)
	}

	s.audit(domain.EventLoginSuccess, profile.UserID, string(platform), "", traceID)
	s.info(ctx, "local login success", "local_login_success", string(platform), profile.UserID)
	return LocalAuthOutput{
		SessionToken: rawToken, ExpiresAt: session.ExpiresAt,
		User: profile, FirstLogin: false,
	}, nil
}

func (s *LocalAuthService) fail(ctx context.Context, code apperr.Code, userID, platform, reason, traceID string, cause error) error {
	ae := apperr.New(code, cause)
	ae.Reason = reason
	s.audit(domain.EventLoginFailure, userID, platform, string(code), traceID)
	if s.Logger != nil {
		s.Logger.Info(ctx, "local auth failure", "event", "local_auth_failure",
			"code", string(code), "reason", reason, "platform", platform, "user_id", userID)
	}
	return ae
}

func (s *LocalAuthService) audit(eventType, userID, platform, code, traceID string) {
	if s.Audit == nil {
		return
	}
	s.Audit.Emit(domain.AuthEvent{
		EventID: newEventID(), Type: eventType, UserID: userID, Platform: platform,
		ErrorCode: code, TraceID: traceID, OccurredAt: s.now().UnixMilli(),
	})
}

func (s *LocalAuthService) info(ctx context.Context, msg, event, platform, userID string) {
	if s.Logger == nil {
		return
	}
	s.Logger.Info(ctx, msg, "event", event, "platform", platform, "user_id", userID)
}

func (s *LocalAuthService) warn(ctx context.Context, msg, event, userID string) {
	if s.Logger == nil {
		return
	}
	s.Logger.Warn(ctx, msg, "event", event, "user_id", userID)
}
