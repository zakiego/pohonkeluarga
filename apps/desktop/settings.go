package main

import (
	"encoding/json"
	"errors"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

// The server people sign in to unless they pick their own family's.
const defaultServer = "https://pohonkeluarga.zakiego.com"

var errInvalidServer = errors.New("invalid_server")

type settings struct {
	// The server's origin, like https://example.com. Empty until the first sign-in.
	Server string `json:"server"`
}

func loadSettings(path string) settings {
	var s settings
	b, err := os.ReadFile(path)
	if err != nil {
		return s
	}
	if json.Unmarshal(b, &s) != nil {
		return settings{}
	}
	if server, err := normalizeServer(s.Server); err == nil {
		s.Server = server
	} else {
		s.Server = ""
	}
	return s
}

func saveSettings(path string, s settings) error {
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, b, 0o600)
}

// normalizeServer turns what someone typed, like "family.example.com/app",
// into an origin. Plain http is only for a server on this machine.
func normalizeServer(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", errInvalidServer
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil {
		return "", errInvalidServer
	}
	switch u.Scheme {
	case "https":
	case "http":
		if !isLocalHost(u.Hostname()) {
			return "", errInvalidServer
		}
	default:
		return "", errInvalidServer
	}
	return u.Scheme + "://" + strings.ToLower(u.Host), nil
}

func isLocalHost(host string) bool {
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}
