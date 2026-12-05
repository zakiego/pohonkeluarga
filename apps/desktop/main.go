package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/plugins/updater"
)

// SignInEnded tells the sign-in screen why a sign-in stopped without
// signing in: "denied", "expired" or "failed".
var SignInEnded = mygo.NewEvent[string]("signInEnded")

// Desktop is the sign-in screen's side of the app. Once signed in, the window
// shows the web app of the server, signed in with the session cookie.
type Desktop struct {
	mu           sync.Mutex
	win          *mygo.Window
	settingsPath string
	settings     settings
	client       *http.Client
	cancel       context.CancelFunc
	approvalURL  string
}

// openBrowser opens the approval page in the default browser.
var openBrowser = func(url string) { _ = mygo.Shell.OpenExternal(url) }

// State is what the sign-in screen shows.
type State struct {
	Server        string `json:"server"`
	DefaultServer string `json:"defaultServer"`
}

// SignInStart is a sign-in waiting for approval in the browser.
type SignInStart struct {
	// The code the approval page shows, to compare.
	UserCode string `json:"userCode"`
	Server   string `json:"server"`
}

// State returns the server to sign in to.
func (d *Desktop) State() State {
	d.mu.Lock()
	defer d.mu.Unlock()
	server := d.settings.Server
	if server == "" {
		server = defaultServer
	}
	return State{Server: server, DefaultServer: defaultServer}
}

// SignIn starts signing in to server: it opens the approval page in the
// browser and waits for the person to approve it there. Errors are
// "invalid_server", "outdated_server" and "unreachable".
func (d *Desktop) SignIn(server string) (SignInStart, error) {
	server, err := normalizeServer(server)
	if err != nil {
		return SignInStart{}, err
	}
	d.CancelSignIn()

	ctx, cancel := context.WithCancel(context.Background())
	reqCtx, reqCancel := context.WithTimeout(ctx, 15*time.Second)
	dc, err := requestCode(reqCtx, d.client, server)
	reqCancel()
	if err != nil {
		cancel()
		if errors.Is(err, errOutdated) {
			return SignInStart{}, errOutdated
		}
		log.Printf("sign in: %v", err)
		return SignInStart{}, errors.New("unreachable")
	}

	d.mu.Lock()
	d.cancel = cancel
	d.approvalURL = dc.VerificationURIComplete
	d.settings.Server = server
	if err := saveSettings(d.settingsPath, d.settings); err != nil {
		log.Printf("save settings: %v", err)
	}
	d.mu.Unlock()

	go openBrowser(dc.VerificationURIComplete)
	go d.wait(ctx, server, dc)
	return SignInStart{UserCode: dc.UserCode, Server: server}, nil
}

func (d *Desktop) wait(ctx context.Context, server string, dc deviceCode) {
	cookies, err := pollToken(ctx, d.client, server, dc)
	if ctx.Err() != nil {
		return // canceled
	}
	if err == nil {
		err = d.storeSession(server, cookies)
	}
	if err != nil {
		reason := "failed"
		if errors.Is(err, errDenied) {
			reason = "denied"
		} else if errors.Is(err, errExpired) {
			reason = "expired"
		} else {
			log.Printf("sign in: %v", err)
		}
		_ = SignInEnded.Emit(d.win, reason)
		return
	}
	_ = d.win.Page().LoadURL(server + "/app")
	if !mygo.App.IsActive() {
		mygo.App.Focus()
	}
}

// OpenApproval opens the approval page of the sign-in under way again.
func (d *Desktop) OpenApproval() {
	d.mu.Lock()
	u := d.approvalURL
	d.mu.Unlock()
	if u != "" {
		go openBrowser(u)
	}
}

// CancelSignIn stops waiting for approval.
func (d *Desktop) CancelSignIn() {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.cancel != nil {
		d.cancel()
		d.cancel = nil
	}
	d.approvalURL = ""
}

// Open shows the web app of the server signed in to, as after the app was
// offline.
func (d *Desktop) Open() {
	server := d.State().Server
	if hasSession(server) {
		_ = d.win.Page().LoadURL(server + "/app")
		return
	}
	_ = d.win.Page().LoadURL("/")
}

// storeSession copies the session cookies of the token response into the web
// view's cookie store.
func (d *Desktop) storeSession(server string, cookies []*http.Cookie) error {
	host := hostOf(server)
	for _, c := range cookies {
		expires := c.Expires
		if c.MaxAge > 0 {
			expires = time.Now().Add(time.Duration(c.MaxAge) * time.Second)
		}
		sameSite := mygo.CookieSameSiteLax
		switch c.SameSite {
		case http.SameSiteStrictMode:
			sameSite = mygo.CookieSameSiteStrict
		case http.SameSiteNoneMode:
			sameSite = mygo.CookieSameSiteNone
		}
		err := mygo.Cookies.Set(mygo.Cookie{
			Name:     c.Name,
			Value:    c.Value,
			Domain:   host,
			Path:     c.Path,
			Expires:  expires,
			Secure:   c.Secure,
			HTTPOnly: c.HttpOnly,
			SameSite: sameSite,
		})
		if err != nil {
			return err
		}
	}
	return nil
}

func hostOf(server string) string {
	host := strings.TrimPrefix(strings.TrimPrefix(server, "https://"), "http://")
	if i := strings.LastIndex(host, ":"); i >= 0 && !strings.Contains(host[i:], "]") {
		host = host[:i]
	}
	return strings.Trim(host, "[]")
}

// hasSession tells whether the web view holds a session cookie for server.
func hasSession(server string) bool {
	cookies, err := mygo.Cookies.List(mygo.CookieFilter{URL: server + "/app"})
	if err != nil {
		return false
	}
	for _, c := range cookies {
		if strings.HasSuffix(c.Name, "better-auth.session_token") {
			return true
		}
	}
	return false
}

// clearSession deletes the server's Better Auth cookies, which the web app
// found invalid or signed out of.
func clearSession(server string) {
	cookies, err := mygo.Cookies.List(mygo.CookieFilter{URL: server + "/app"})
	if err != nil {
		return
	}
	for _, c := range cookies {
		if strings.Contains(c.Name, "better-auth.") {
			_ = mygo.Cookies.Delete(c)
		}
	}
}

// desktop is the app's one Desktop, bound to the sign-in screen.
var desktop = &Desktop{client: &http.Client{Timeout: 30 * time.Second}}

func main() {
	mygo.Use(updater.Plugin)

	d := desktop
	mygo.Bind(d)

	mygo.App.WhenReady(func() {
		dir, err := mygo.App.Path(mygo.PathUserData)
		if err != nil {
			log.Printf("user data: %v", err)
		}
		d.settingsPath = filepath.Join(dir, "settings.json")
		d.settings = loadSettings(d.settingsPath)

		start := "/"
		if d.settings.Server != "" && hasSession(d.settings.Server) {
			start = d.settings.Server + "/app"
		}

		mygo.App.SetMenu(appMenu(d))
		d.win = mygo.NewWindow(mygo.WindowOptions{
			Title:           "Pohon Keluarga",
			Width:           1200,
			Height:          800,
			MinWidth:        420,
			MinHeight:       520,
			BackgroundColor: "light-dark(#fbfbfb, #090909)", // --background in apps/app/src/styles.css
			StateKey:        "main",
			URL:             start,
			Page: mygo.PageOptions{
				PreloadScript:   signInRedirectScript,
				UserAgentSuffix: "PohonKeluargaDesktop/" + mygo.App.Version(),
			},
		})
		page := d.win.Page()
		page.OnWillNavigate(func(e *mygo.NavigateEvent) {
			server := d.State().Server
			switch classifyNavigation(server, e.URL) {
			case navSignIn:
				e.PreventDefault()
				go func() {
					clearSession(server)
					_ = page.LoadURL("/")
				}()
			case navExternal:
				e.PreventDefault()
				go func() { _ = mygo.Shell.OpenExternal(e.URL) }()
			}
		})
		page.OnDidFailLoad(func(err *mygo.LoadError) {
			// Offline, or the server is down: say so instead of a blank window.
			// A canceled load (a navigation the window turned away) isn't one.
			if err.Code == -999 || err.Code == 102 {
				return
			}
			if classifyNavigation(d.State().Server, err.URL) == navAllow && strings.HasPrefix(err.URL, "http") {
				log.Printf("load: %v", err)
				go func() { _ = page.LoadURL("/?offline=1") }()
			}
		})
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
