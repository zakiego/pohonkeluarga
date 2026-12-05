package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

// The OAuth device flow against the server's Better Auth (RFC 8628): ask for a
// code, let the person approve it in their browser, poll until they do. The
// server side is apps/app/src/server/desktop-auth.ts.

const clientID = "pohonkeluarga-desktop"

var (
	errDenied   = errors.New("denied")
	errExpired  = errors.New("expired")
	errOutdated = errors.New("outdated_server")
)

type deviceCode struct {
	DeviceCode string `json:"device_code"`
	UserCode   string `json:"user_code"`
	// The approval page with the code filled in.
	VerificationURIComplete string `json:"verification_uri_complete"`
	ExpiresIn               int    `json:"expires_in"`
	Interval                int    `json:"interval"`
}

type oauthError struct {
	Error       string `json:"error"`
	Description string `json:"error_description"`
}

func postJSON(ctx context.Context, client *http.Client, url string, body any) (*http.Response, error) {
	b, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	return client.Do(req)
}

// requestCode starts a sign-in on server, an origin like https://example.com.
func requestCode(ctx context.Context, client *http.Client, server string) (deviceCode, error) {
	var dc deviceCode
	resp, err := postJSON(ctx, client, server+"/api/auth/device/code", map[string]string{"client_id": clientID})
	if err != nil {
		return dc, err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound {
		// A server from before desktop sign-in, or not Pohon Keluarga at all.
		return dc, errOutdated
	}
	if resp.StatusCode != http.StatusOK {
		return dc, fmt.Errorf("device code: %s", resp.Status)
	}
	if err := json.NewDecoder(resp.Body).Decode(&dc); err != nil {
		return dc, errOutdated
	}
	if dc.DeviceCode == "" || dc.UserCode == "" || !strings.HasPrefix(dc.VerificationURIComplete, server+"/") {
		return dc, errOutdated
	}
	return dc, nil
}

// pollToken waits for the person to approve dc and returns the session token,
// which the app sends as a bearer token.
func pollToken(ctx context.Context, client *http.Client, server string, dc deviceCode) (string, error) {
	interval := time.Duration(max(dc.Interval, 1)) * time.Second
	deadline := time.Now().Add(time.Duration(max(dc.ExpiresIn, 1)) * time.Second)
	body := map[string]string{
		"grant_type":  "urn:ietf:params:oauth:grant-type:device_code",
		"device_code": dc.DeviceCode,
		"client_id":   clientID,
	}
	for {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-time.After(interval):
		}
		if time.Now().After(deadline) {
			return "", errExpired
		}
		resp, err := postJSON(ctx, client, server+"/api/auth/device/token", body)
		if err != nil {
			if ctx.Err() != nil {
				return "", ctx.Err()
			}
			continue // a dropped connection; try again on the next tick
		}
		if resp.StatusCode == http.StatusOK {
			var tok struct {
				AccessToken string `json:"access_token"`
			}
			err := json.NewDecoder(resp.Body).Decode(&tok)
			resp.Body.Close()
			if err != nil || tok.AccessToken == "" {
				return "", errOutdated
			}
			return tok.AccessToken, nil
		}
		var e oauthError
		_ = json.NewDecoder(resp.Body).Decode(&e)
		resp.Body.Close()
		switch e.Error {
		case "authorization_pending":
		case "slow_down":
			interval += 2 * time.Second
		case "access_denied":
			return "", errDenied
		case "expired_token", "invalid_grant":
			return "", errExpired
		default:
			if resp.StatusCode >= 500 {
				continue
			}
			return "", fmt.Errorf("device token: %s %s", resp.Status, e.Error)
		}
	}
}
