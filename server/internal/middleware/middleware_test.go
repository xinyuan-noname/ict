package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func assertCORSHeaders(t *testing.T, h http.Header) {
	t.Helper()
	want := map[string]string{
		"Access-Control-Allow-Origin":   "*",
		"Access-Control-Allow-Headers":  "Authorization, Content-Type, Idempotency-Key",
		"Access-Control-Allow-Methods":  "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		"Access-Control-Max-Age":        "600",
		"Access-Control-Expose-Headers": "Retry-After, X-Trace-Id",
	}
	for key, value := range want {
		if got := h.Get(key); got != value {
			t.Errorf("%s = %q, want %q", key, got, value)
		}
	}
	if got := h.Get("Access-Control-Allow-Credentials"); got != "" {
		t.Errorf("Access-Control-Allow-Credentials = %q, must stay unset (bearer auth, no cross-origin cookies)", got)
	}
}

func TestCORSPreflightShortCircuitsWith204(t *testing.T) {
	nextCalled := false
	handler := CORS()(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		nextCalled = true
		w.WriteHeader(http.StatusOK)
	}))
	req := httptest.NewRequest(http.MethodOptions, "/v1/auth/local/login", nil)
	req.Header.Set("Origin", "https://web.example.test")
	req.Header.Set("Access-Control-Request-Method", "POST")
	req.Header.Set("Access-Control-Request-Headers", "authorization,content-type")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("preflight status = %d, want 204", rec.Code)
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("preflight body = %q, want empty", rec.Body.String())
	}
	if nextCalled {
		t.Fatal("preflight OPTIONS must not reach the route handler (ServeMux would reject it)")
	}
	assertCORSHeaders(t, rec.Header())
}

func TestCORSHeadersOnSuccessAndErrorResponses(t *testing.T) {
	cases := []struct {
		name   string
		status int
	}{
		{"success", http.StatusOK},
		{"bad request error envelope", http.StatusBadRequest},
		{"unauthorized", http.StatusUnauthorized},
		{"not found", http.StatusNotFound},
		{"rate limited", http.StatusTooManyRequests},
		{"internal error", http.StatusInternalServerError},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			nextCalled := false
			handler := CORS()(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				nextCalled = true
				if r.Method != http.MethodGet {
					t.Errorf("method = %q, want GET", r.Method)
				}
				w.Header().Set("Content-Type", "application/json; charset=utf-8")
				w.WriteHeader(tc.status)
				_, _ = w.Write([]byte(`{"code":"AUTH_006"}`))
			}))
			req := httptest.NewRequest(http.MethodGet, "/v1/auth/me", nil)
			req.Header.Set("Origin", "https://web.example.test")
			req.Header.Set("Authorization", "Bearer token")
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)

			if !nextCalled {
				t.Fatal("non-OPTIONS request must reach the next handler")
			}
			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d", rec.Code, tc.status)
			}
			if rec.Body.String() != `{"code":"AUTH_006"}` {
				t.Fatalf("body = %q, response must pass through unchanged", rec.Body.String())
			}
			assertCORSHeaders(t, rec.Header())
		})
	}
}

func TestCORSLeavesExistingHeadersAlone(t *testing.T) {
	handler := CORS()(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Trace-Id", "trace-abc")
		w.Header().Set("Set-Cookie", "ict_wx_bind=abc; Path=/v1/auth/wechat; HttpOnly; SameSite=Lax")
		w.WriteHeader(http.StatusOK)
	}))
	req := httptest.NewRequest(http.MethodPost, "/v1/auth/wechat/authorize", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if got := rec.Header().Get("X-Trace-Id"); got != "trace-abc" {
		t.Fatalf("X-Trace-Id = %q, existing header must be preserved", got)
	}
	if got := rec.Header().Get("Set-Cookie"); got == "" {
		t.Fatal("existing Set-Cookie header must be preserved")
	}
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "*" {
		t.Fatalf("Access-Control-Allow-Origin = %q", got)
	}
}
