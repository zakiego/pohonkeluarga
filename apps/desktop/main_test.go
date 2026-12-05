package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"
)

func TestNormalizeServer(t *testing.T) {
	cases := map[string]string{
		"pohonkeluarga.zakiego.com":          "https://pohonkeluarga.zakiego.com",
		" https://Family.Example.com/app/x ": "https://family.example.com",
		"http://localhost:4920":              "http://localhost:4920",
		"http://127.0.0.1:4931/":             "http://127.0.0.1:4931",
		"https://example.com:8443":           "https://example.com:8443",
	}
	for in, want := range cases {
		got, err := normalizeServer(in)
		if err != nil || got != want {
			t.Errorf("normalizeServer(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"", "http://example.com", "ftp://example.com", "https://user:pw@example.com", "https://"} {
		if got, err := normalizeServer(in); err == nil {
			t.Errorf("normalizeServer(%q) = %q, want an error", in, got)
		}
	}
}

func TestSettingsRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "nested", "settings.json")
	if s := loadSettings(path); s.Server != "" {
		t.Fatalf("missing file: %+v", s)
	}
	if err := saveSettings(path, settings{Server: "https://example.com"}); err != nil {
		t.Fatal(err)
	}
	if s := loadSettings(path); s.Server != "https://example.com" {
		t.Fatalf("got %+v", s)
	}
}

func TestClassifyNavigation(t *testing.T) {
	const server = "https://family.example.com"
	cases := []struct {
		url  string
		want navAction
	}{
		{"https://family.example.com/app", navAllow},
		{"https://family.example.com/app/t/abc?view=both", navAllow},
		{"https://family.example.com/invite/tok", navAllow},
		{"https://family.example.com/login?next=%2Fapp", navSignIn},
		{"https://family.example.com/login?from=desktop", navSignIn},
		{"https://family.example.com/signup/", navSignIn},
		{"https://family.example.com/", navExternal},
		{"https://family.example.com/docs/mcp", navExternal},
		{"https://github.com/zakiego/pohonkeluarga", navExternal},
		{"mygo://localhost/", navAllow},
		{"about:blank", navAllow},
	}
	for _, c := range cases {
		if got := classifyNavigation(server, c.url); got != c.want {
			t.Errorf("classifyNavigation(%q) = %v, want %v", c.url, got, c.want)
		}
	}
}

func TestHostOf(t *testing.T) {
	for in, want := range map[string]string{
		"https://example.com":      "example.com",
		"http://127.0.0.1:4931":    "127.0.0.1",
		"https://example.com:8443": "example.com",
		"http://[::1]:4920":        "::1",
	} {
		if got := hostOf(in); got != want {
			t.Errorf("hostOf(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestMenuLanguage(t *testing.T) {
	for in, want := range map[string]string{"en-US": "en", "id-ID": "id", "de-DE": "id", "en_GB": "en"} {
		if got := menuLanguage([]string{in}); got != want {
			t.Errorf("menuLanguage(%q) = %q, want %q", in, got, want)
		}
	}
	if got := menuLanguage([]string{"de", "en"}); got != "en" {
		t.Errorf("fallback through the list: got %q", got)
	}
}

// fakeServer answers like Better Auth's device authorization plugin: pending
// until the test flips approved or denied.
func fakeServer(t *testing.T, outcome *atomic.Value) *httptest.Server {
	t.Helper()
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["client_id"] != clientID {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(oauthError{Error: "invalid_client"})
			return
		}
		switch r.URL.Path {
		case "/api/auth/device/code":
			_ = json.NewEncoder(w).Encode(deviceCode{
				DeviceCode: "dev-123", UserCode: "ABCDEFGH",
				VerificationURIComplete: srv.URL + "/device?user_code=ABCDEFGH",
				ExpiresIn:               60, Interval: 1,
			})
		case "/api/auth/device/token":
			switch outcome.Load().(string) {
			case "approved":
				http.SetCookie(w, &http.Cookie{Name: "better-auth.session_token", Value: "tok.sig", Path: "/", HttpOnly: true, MaxAge: 3600, SameSite: http.SameSiteLaxMode})
				_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "tok", "token_type": "Bearer"})
			case "denied":
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(oauthError{Error: "access_denied"})
			default:
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(oauthError{Error: "authorization_pending"})
			}
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestDeviceFlowApproved(t *testing.T) {
	var outcome atomic.Value
	outcome.Store("pending")
	srv := fakeServer(t, &outcome)
	ctx := context.Background()

	dc, err := requestCode(ctx, srv.Client(), srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	if dc.UserCode != "ABCDEFGH" {
		t.Fatalf("user code %q", dc.UserCode)
	}
	outcome.Store("approved")
	cookies, err := pollToken(ctx, srv.Client(), srv.URL, dc)
	if err != nil {
		t.Fatal(err)
	}
	if len(cookies) != 1 || cookies[0].Name != "better-auth.session_token" || cookies[0].Value != "tok.sig" {
		t.Fatalf("cookies %+v", cookies)
	}
}

func TestDeviceFlowDenied(t *testing.T) {
	var outcome atomic.Value
	outcome.Store("denied")
	srv := fakeServer(t, &outcome)
	dc, err := requestCode(context.Background(), srv.Client(), srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pollToken(context.Background(), srv.Client(), srv.URL, dc); !errors.Is(err, errDenied) {
		t.Fatalf("got %v, want errDenied", err)
	}
}

func TestDeviceFlowCanceled(t *testing.T) {
	var outcome atomic.Value
	outcome.Store("pending")
	srv := fakeServer(t, &outcome)
	dc, err := requestCode(context.Background(), srv.Client(), srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := pollToken(ctx, srv.Client(), srv.URL, dc); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want context.Canceled", err)
	}
}

func TestOutdatedServer(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	t.Cleanup(srv.Close)
	if _, err := requestCode(context.Background(), srv.Client(), srv.URL); !errors.Is(err, errOutdated) {
		t.Fatalf("got %v, want errOutdated", err)
	}
}
