package handler

import (
	"net/http"
	"time"

	"ict/server/internal/middleware"
	"ict/server/internal/platform/apperr"
	"ict/server/internal/platform/logx"
	"ict/server/internal/service"
)

// localAuthRequest 是本地账号注册/登录共用请求体。
// 注册契约含可选 clientVersion；登录也容忍该字段，不因前端多传而报错。
type localAuthRequest struct {
	Username      string `json:"username"`
	Password      string `json:"password"`
	Platform      string `json:"platform"`
	ClientVersion string `json:"clientVersion"`
}

// localAvailability 返回本地账号能力。自托管构建始终启用本地账号与注册；
// 响应字段固定，前端可据此决定是否展示本地登录/注册入口。
func (s *Server) localAvailability(w http.ResponseWriter, r *http.Request) {
	tid := logx.TraceID(r.Context())
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, tid, http.StatusOK, map[string]any{
		"enabled":       true,
		"signupEnabled": true,
		"traceId":       tid,
	})
}

// localRegister 处理 POST /v1/auth/local/register：注册成功即签发会话，firstLogin=true。
func (s *Server) localRegister(w http.ResponseWriter, r *http.Request) {
	tid := logx.TraceID(r.Context())
	if s.LocalAuth == nil {
		apperr.Write(w, apperr.Auth014, tid, 0)
		return
	}
	var req localAuthRequest
	if err := decode(r, &req); err != nil {
		apperr.Write(w, apperr.Auth006, tid, 0)
		return
	}
	out, err := s.LocalAuth.Register(r.Context(), service.LocalRegisterInput{
		Username: req.Username, Password: req.Password, Platform: req.Platform,
		ClientVersion: req.ClientVersion,
		RemoteIP:      middleware.ClientIP(r, s.Cfg.TrustedProxies),
	})
	if err != nil {
		apperr.Write(w, apperr.Normalize(err), tid, service.RetryAfter(err))
		return
	}
	writeLocalAuthResponse(w, tid, out)
}

// localLogin 处理 POST /v1/auth/local/login：校验密码后签发会话，firstLogin=false。
func (s *Server) localLogin(w http.ResponseWriter, r *http.Request) {
	tid := logx.TraceID(r.Context())
	if s.LocalAuth == nil {
		apperr.Write(w, apperr.Auth014, tid, 0)
		return
	}
	var req localAuthRequest
	if err := decode(r, &req); err != nil {
		apperr.Write(w, apperr.Auth006, tid, 0)
		return
	}
	out, err := s.LocalAuth.Login(r.Context(), service.LocalLoginInput{
		Username: req.Username, Password: req.Password, Platform: req.Platform,
		RemoteIP: middleware.ClientIP(r, s.Cfg.TrustedProxies),
	})
	if err != nil {
		apperr.Write(w, apperr.Normalize(err), tid, service.RetryAfter(err))
		return
	}
	writeLocalAuthResponse(w, tid, out)
}

// writeLocalAuthResponse 复用华为登录的响应结构，保证字段完全一致：
// sessionToken / expiresAt(RFC3339 UTC) / user{userId, displayName} / firstLogin / traceId。
func writeLocalAuthResponse(w http.ResponseWriter, tid string, out service.LocalAuthOutput) {
	writeJSON(w, tid, http.StatusOK, loginResponse{
		SessionToken: out.SessionToken,
		ExpiresAt:    out.ExpiresAt.UTC().Format(time.RFC3339),
		User:         brief(out.User),
		FirstLogin:   out.FirstLogin,
		TraceID:      tid,
	})
}
