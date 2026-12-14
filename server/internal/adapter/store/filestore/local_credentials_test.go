package filestore

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"ict/server/internal/domain"
)

func sampleCredential(username, userID string) domain.LocalCredential {
	now := time.Date(2026, 12, 15, 8, 0, 0, 0, time.UTC)
	return domain.LocalCredential{
		Username: username, UserID: userID,
		PasswordHash: "pbkdf2-sha256$120000$c2FsdHNhbHRzYWx0c2FsdA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
		CreatedAt:    now, UpdatedAt: now,
	}
}

func TestLocalCredentialsPersistAndRejectDuplicateUsername(t *testing.T) {
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "auth.json")
	store, err := OpenWithOptions(path, Options{Namespace: "real", Mode: "real"})
	if err != nil {
		t.Fatal(err)
	}
	cred := sampleCredential("alice", "u_local_1")
	created, err := store.CreateLocalCredential(ctx, cred)
	if err != nil || !created {
		t.Fatalf("create: created=%v err=%v", created, err)
	}
	created, err = store.CreateLocalCredential(ctx, sampleCredential("alice", "u_local_2"))
	if err != nil || created {
		t.Fatalf("duplicate create: created=%v err=%v, want false/nil", created, err)
	}
	got, found, err := store.FindLocalCredential(ctx, "alice")
	if err != nil || !found {
		t.Fatalf("find: found=%v err=%v", found, err)
	}
	if got != cred {
		t.Fatalf("credential roundtrip mismatch: %+v != %+v", got, cred)
	}

	// 重新打开后仍可读取，且 header 未变化；同文件可并存 users/sessions。
	reopened, err := OpenWithOptions(path, Options{Namespace: "real", Mode: "real"})
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	got2, found, err := reopened.FindLocalCredential(ctx, "alice")
	if err != nil || !found || got2 != cred {
		t.Fatalf("credential lost after reopen: found=%v err=%v got=%+v", found, err, got2)
	}
	if reopened.Namespace() != "real" || reopened.Mode() != "real" {
		t.Fatalf("header changed: %s/%s", reopened.Namespace(), reopened.Mode())
	}
	if _, err := OpenWithOptions(path, Options{Namespace: "real-mock", Mode: "mock"}); !errors.Is(err, ErrNamespaceMismatch) {
		t.Fatalf("namespace guard must still apply with local credentials present, got %v", err)
	}

	// 与用户档案、会话共存于同一文件。
	now := time.Date(2026, 12, 15, 8, 0, 0, 0, time.UTC)
	profile, createdProfile, err := reopened.UpsertByOpenID(ctx, domain.LocalOpenID("alice"), "", now)
	if err != nil || !createdProfile {
		t.Fatalf("upsert profile: created=%v err=%v", createdProfile, err)
	}
	sess, err := domain.NewSession("hash-local", profile.UserID, domain.Platform("web"), now, 24*time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	if err := reopened.Insert(ctx, *sess); err != nil {
		t.Fatal(err)
	}
	again, err := OpenWithOptions(path, Options{Namespace: "real", Mode: "real"})
	if err != nil {
		t.Fatal(err)
	}
	if _, ok, _ := again.FindByID(ctx, profile.UserID); !ok {
		t.Fatal("profile lost")
	}
	if s, ok, _ := again.FindByHash(ctx, "hash-local"); !ok || s.UserID != profile.UserID {
		t.Fatal("session lost")
	}
	if _, ok, _ := again.FindLocalCredential(ctx, "alice"); !ok {
		t.Fatal("credential lost alongside profile/session")
	}
}

// 旧 auth.json 没有 localCredentials 字段（以及显式 null）时必须能正常打开并写入新凭据，
// 同时保留既有用户、会话、header。
func TestLocalCredentialsLegacyFileCompatibility(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 12, 15, 8, 0, 0, 0, time.UTC)
	legacyUser := domain.UserProfile{
		UserID: "u_legacy", OpenID: "huawei_openid_1", DisplayName: "旧用户",
		Status: domain.StatusActive, CreatedAt: now, LastLoginAt: now,
	}
	legacySession := domain.Session{
		TokenHash: "legacy-hash", UserID: "u_legacy", Platform: domain.PlatformAndroid,
		IssuedAt: now, ExpiresAt: now.Add(24 * time.Hour),
	}
	base := map[string]any{
		"namespace": "real",
		"mode":      "real",
		"users":     map[string]any{"u_legacy": legacyUser},
		"openIds":   map[string]any{"huawei_openid_1": "u_legacy"},
		"sessions":  map[string]any{"legacy-hash": legacySession},
		"codes":     map[string]any{},
		"events":    []any{},
	}

	cases := []struct {
		name  string
		extra map[string]any
	}{
		{"field absent", nil},
		{"field null", map[string]any{"localCredentials": nil}},
		{"field empty object", map[string]any{"localCredentials": map[string]any{}}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "auth.json")
			doc := map[string]any{}
			for k, v := range base {
				doc[k] = v
			}
			for k, v := range tc.extra {
				doc[k] = v
			}
			raw, err := json.MarshalIndent(doc, "", "  ")
			if err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, raw, 0o600); err != nil {
				t.Fatal(err)
			}

			store, err := OpenWithOptions(path, Options{Namespace: "real", Mode: "real"})
			if err != nil {
				t.Fatalf("open legacy file: %v", err)
			}
			if _, found, err := store.FindLocalCredential(ctx, "alice"); err != nil || found {
				t.Fatalf("unexpected local credential on legacy file: found=%v err=%v", found, err)
			}
			if _, ok, err := store.FindByID(ctx, "u_legacy"); err != nil || !ok {
				t.Fatalf("legacy user lost: ok=%v err=%v", ok, err)
			}
			if _, ok, err := store.FindByHash(ctx, "legacy-hash"); err != nil || !ok {
				t.Fatalf("legacy session lost: ok=%v err=%v", ok, err)
			}

			cred := sampleCredential("alice", "u_local_1")
			created, err := store.CreateLocalCredential(ctx, cred)
			if err != nil || !created {
				t.Fatalf("create on legacy store: created=%v err=%v", created, err)
			}
			reopened, err := OpenWithOptions(path, Options{Namespace: "real", Mode: "real"})
			if err != nil {
				t.Fatalf("reopen upgraded file: %v", err)
			}
			if got, ok, err := reopened.FindLocalCredential(ctx, "alice"); err != nil || !ok || got != cred {
				t.Fatalf("credential not persisted: ok=%v err=%v got=%+v", ok, err, got)
			}
			if _, ok, _ := reopened.FindByID(ctx, "u_legacy"); !ok {
				t.Fatal("legacy user lost after upgrade")
			}
			if s, ok, _ := reopened.FindByHash(ctx, "legacy-hash"); !ok || s.UserID != "u_legacy" {
				t.Fatal("legacy session lost after upgrade")
			}
			onDisk, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			disk := string(onDisk)
			if !strings.Contains(disk, `"localCredentials"`) || !strings.Contains(disk, `"pbkdf2-sha256$`) {
				t.Fatal("local credential not written into auth.json")
			}
			if !strings.Contains(disk, `"u_legacy"`) || !strings.Contains(disk, `"legacy-hash"`) {
				t.Fatal("legacy data dropped from auth.json")
			}
		})
	}
}
