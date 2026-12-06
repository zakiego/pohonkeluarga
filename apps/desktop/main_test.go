package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/egoist/mygo/ui"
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

func TestMessages(t *testing.T) {
	defer func(l string) { locale = l }(locale)
	locale = "en"
	if got := tr("trees.people", "count", 1); got != "1 person" {
		t.Errorf("one: %q", got)
	}
	if got := tr("trees.people", "count", 3); got != "3 people" {
		t.Errorf("other: %q", got)
	}
	if got := tr("tree.generation", "n", 2); got != "Generation 2" {
		t.Errorf("param: %q", got)
	}
	locale = "id"
	if got := tr("trees.people", "count", 1); !strings.Contains(got, "1") || strings.Contains(got, "{") {
		t.Errorf("id plural: %q", got)
	}
	if got := tr("no.such.key"); got != "no.such.key" {
		t.Errorf("missing key: %q", got)
	}
	for key := range catalogs["en"] {
		if _, ok := catalogs["id"][key]; !ok {
			t.Errorf("%s has no Indonesian", key)
		}
	}
}

func TestPickLocale(t *testing.T) {
	for in, want := range map[string]string{"en-US": "en", "id-ID": "id", "de-DE": "id", "en_GB": "en"} {
		if got := pickLocale([]string{in}); got != want {
			t.Errorf("pickLocale(%q) = %q, want %q", in, got, want)
		}
	}
	if got := pickLocale([]string{"de", "en"}); got != "en" {
		t.Errorf("fallback through the list: got %q", got)
	}
}

// fakeServer answers like the Pohon Keluarga server: Better Auth's device
// flow, and the MCP tools the app calls.
type fakeServer struct {
	*httptest.Server
	mu       sync.Mutex
	outcome  string // pending, approved, denied
	token    string
	trees    []treeSummary
	people   map[string][]card
	calls    []string
	lastArgs map[string]map[string]any
	signOuts int
}

func newFakeServer(t *testing.T) *fakeServer {
	t.Helper()
	f := &fakeServer{outcome: "pending", token: "tok-1", people: map[string][]card{}}
	f.Server = httptest.NewServer(http.HandlerFunc(f.serve))
	t.Cleanup(f.Close)
	return f
}

func (f *fakeServer) serve(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var body map[string]any
	_ = json.NewDecoder(r.Body).Decode(&body)
	switch r.URL.Path {
	case "/api/auth/device/code":
		if body["client_id"] != clientID {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		_ = json.NewEncoder(w).Encode(deviceCode{
			DeviceCode: "dev-123", UserCode: "ABCDEFGH",
			VerificationURIComplete: f.URL + "/device?user_code=ABCDEFGH",
			ExpiresIn:               60, Interval: 1,
		})
	case "/api/auth/device/token":
		switch f.outcome {
		case "approved":
			_ = json.NewEncoder(w).Encode(map[string]any{"access_token": f.token, "token_type": "Bearer"})
		case "denied":
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(oauthError{Error: "access_denied"})
		default:
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(oauthError{Error: "authorization_pending"})
		}
	case "/api/auth/desktop/sign-out":
		f.signOuts++
		_ = json.NewEncoder(w).Encode(map[string]any{"success": true})
	case "/api/mcp":
		if r.Header.Get("Authorization") != "Bearer "+f.token {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		params, _ := body["params"].(map[string]any)
		name, _ := params["name"].(string)
		args, _ := params["arguments"].(map[string]any)
		f.calls = append(f.calls, name)
		if f.lastArgs == nil {
			f.lastArgs = map[string]map[string]any{}
		}
		f.lastArgs[name] = args
		result := f.tool(name, args)
		_ = json.NewEncoder(w).Encode(map[string]any{"jsonrpc": "2.0", "id": body["id"], "result": result})
	default:
		http.NotFound(w, r)
	}
}

func (f *fakeServer) tool(name string, args map[string]any) map[string]any {
	ok := func(v any) map[string]any { return map[string]any{"content": []any{}, "structuredContent": v} }
	switch name {
	case "list_trees":
		return ok(map[string]any{"trees": f.trees})
	case "create_tree":
		id := "t" + string(rune('0'+len(f.trees)+1))
		f.trees = append(f.trees, treeSummary{ID: id, Name: args["name"].(string), Role: "owner"})
		return ok(map[string]any{"id": id})
	case "get_tree_view":
		id := args["tree_id"].(string)
		cards := f.people[id]
		v := map[string]any{
			"tree": map[string]any{"id": id, "name": "Keluarga"}, "role": "owner", "people": len(cards),
			"card":  map[string]any{"width": 184, "height": 60, "rowGap": 88},
			"cards": cards, "lines": []line{}, "knots": []knot{},
			"focus_id": nil, "width": 0, "height": 0, "depths": 0,
		}
		if len(cards) > 0 {
			v["focus_id"], v["width"], v["height"], v["depths"] = cards[0].ID, 304, 60, 1
			if fid, _ := args["focus_person_id"].(string); fid != "" {
				v["focus_id"] = fid
			}
			if len(cards) > 1 {
				v["lines"] = []line{{D: "M212 60C212 100,212 100,212 148", Kind: "biological"}}
			}
		}
		return ok(v)
	case "get_person":
		pid := args["person_id"].(string)
		return ok(map[string]any{
			"person":  map[string]any{"id": pid, "name": "Hasan", "nicknames": []string{"Acan"}, "gender": "male", "birthDate": "1950", "deceased": false},
			"parents": []any{}, "partners": []any{}, "children": []any{}, "siblings": []any{},
		})
	case "add_person":
		id := args["tree_id"].(string)
		name := args["name"].(string)
		pid := "p" + string(rune('0'+len(f.people[id])+1))
		f.people[id] = append(f.people[id], card{ID: pid, X: 120, Y: 0, Name: &name, Initials: name[:1], Hue: 145})
		return ok(map[string]any{"id": pid})
	}
	return map[string]any{"isError": true, "content": []any{map[string]any{"type": "text", "text": "not_found"}}}
}

func TestDeviceFlow(t *testing.T) {
	f := newFakeServer(t)
	ctx := context.Background()
	dc, err := requestCode(ctx, f.Client(), f.URL)
	if err != nil || dc.UserCode != "ABCDEFGH" {
		t.Fatalf("code %+v, %v", dc, err)
	}
	f.outcome = "approved"
	token, err := pollToken(ctx, f.Client(), f.URL, dc)
	if err != nil || token != "tok-1" {
		t.Fatalf("token %q, %v", token, err)
	}
	f.outcome = "denied"
	if _, err := pollToken(ctx, f.Client(), f.URL, dc); !errors.Is(err, errDenied) {
		t.Fatalf("got %v, want errDenied", err)
	}
	canceled, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := pollToken(canceled, f.Client(), f.URL, dc); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want context.Canceled", err)
	}
	old := httptest.NewServer(http.NotFoundHandler())
	defer old.Close()
	if _, err := requestCode(ctx, old.Client(), old.URL); !errors.Is(err, errOutdated) {
		t.Fatalf("got %v, want errOutdated", err)
	}
}

func testApp(t *testing.T, f *fakeServer) *app {
	t.Helper()
	locale = "en"
	a := newApp()
	a.client = f.Client()
	a.settingsPath = filepath.Join(t.TempDir(), "settings.json")
	var opened atomic.Value
	a.openURL = func(u string) { opened.Store(u) }
	return a
}

// Click Sign in, approve in the browser, and the trees show.
func TestSignInThenTrees(t *testing.T) {
	f := newFakeServer(t)
	f.outcome = "approved"
	f.trees = []treeSummary{{ID: "t1", Name: "Keluarga Rahman", Role: "owner", People: 3}}
	a := testApp(t, f)
	var saved string
	a.saveToken = func(server, token string) error { saved = server + " " + token; return nil }
	a.start("")
	a.signIn.server = f.URL

	tt := ui.NewTester(a.view, 1000, 700)
	if !tt.HasText("Sign in with browser") {
		t.Fatalf("sign-in screen texts %q", tt.Texts())
	}
	if err := tt.Click("Sign in with browser"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if a.screen != screenTrees {
		t.Fatalf("screen %v, err %q", a.screen, a.signIn.err)
	}
	if saved != f.URL+" tok-1" {
		t.Errorf("saved token %q", saved)
	}
	if !tt.HasText("Keluarga Rahman") || !tt.HasText("3 people · Owner") {
		t.Errorf("trees texts %q", tt.Texts())
	}
}

func TestDeniedSignIn(t *testing.T) {
	f := newFakeServer(t)
	f.outcome = "denied"
	a := testApp(t, f)
	a.start("")
	a.signIn.server = f.URL
	tt := ui.NewTester(a.view, 1000, 700)
	if err := tt.Click("Sign in with browser"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if a.screen != screenSignIn || !tt.HasText("Sign-in was denied in the browser.") {
		t.Errorf("screen %v, texts %q", a.screen, tt.Texts())
	}
}

// A new tree, its first person, and the person's panel.
func TestTreeFlow(t *testing.T) {
	f := newFakeServer(t)
	a := testApp(t, f)
	a.settings.Server = f.URL
	a.start(f.token)

	tt := ui.NewTester(a.view, 1200, 800)
	if !tt.HasText("No trees yet") {
		t.Fatalf("empty texts %q", tt.Texts())
	}
	if err := tt.Click("New tree"); err != nil {
		t.Fatal(err)
	}
	if err := tt.Click("Tree name"); err != nil {
		t.Fatal(err)
	}
	tt.Type("Keluarga")
	if err := tt.Click("Save"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if a.screen != screenTree || !tt.HasText("This tree is empty") {
		t.Fatalf("screen %v, texts %q", a.screen, tt.Texts())
	}
	if err := tt.Click("Add the first person"); err != nil {
		t.Fatal(err)
	}
	if err := tt.Click("Full name"); err != nil {
		t.Fatal(err)
	}
	tt.Type("Hasan")
	if err := tt.Click("Save"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	tt.Frame()
	if !tt.HasText("Hasan") || !tt.HasText("Generation 1") {
		t.Fatalf("tree texts %q", tt.Texts())
	}
	if !tt.HasText("Acan") {
		t.Errorf("panel of the new person: texts %q", tt.Texts())
	}
}

// The server dropping the session sends the app back to sign in.
func TestSignedOutElsewhere(t *testing.T) {
	f := newFakeServer(t)
	a := testApp(t, f)
	a.settings.Server = f.URL
	var deleted string
	a.deleteToken = func(server string) { deleted = server }
	a.start("stale")
	tt := ui.NewTester(a.view, 1000, 700)
	tt.Frame()
	if a.screen != screenSignIn || deleted != f.URL {
		t.Errorf("screen %v, deleted %q, texts %q", a.screen, deleted, tt.Texts())
	}
}

func TestSignOut(t *testing.T) {
	f := newFakeServer(t)
	a := testApp(t, f)
	a.settings.Server = f.URL
	a.start(f.token)
	a.signOut()
	if a.screen != screenSignIn || a.api != nil || f.signOuts != 1 {
		t.Errorf("screen %v, api %v, sign-outs %d", a.screen, a.api, f.signOuts)
	}
}

// Center here opens the person's own family, as the web does since #24:
// the side picked for the last person is dropped.
func TestCenterHereDropsTheSide(t *testing.T) {
	f := newFakeServer(t)
	hasan, budi := "Hasan", "Budi"
	f.people["t1"] = []card{
		{ID: "p1", X: 120, Name: &hasan, Initials: "H", Hue: 145},
		{ID: "p2", X: 344, Name: &budi, Initials: "B", Hue: 25},
	}
	a := testApp(t, f)
	a.settings.Server = f.URL
	a.start(f.token)
	a.openTree("t1", "Keluarga")
	a.tree.branch = "someone-elses-side"
	a.loadPerson("p2")

	tt := ui.NewTester(a.view, 1200, 800)
	tt.Frame()
	if err := tt.Click("Center here"); err != nil {
		t.Fatalf("%v, texts %q", err, tt.Texts())
	}
	tt.Frame()
	args := f.lastArgs["get_tree_view"]
	if args["focus_person_id"] != "p2" {
		t.Errorf("focus %v", args["focus_person_id"])
	}
	if _, sent := args["branch"]; sent {
		t.Errorf("sent the old side: %v", args["branch"])
	}
}

func TestCopyPersonID(t *testing.T) {
	f := newFakeServer(t)
	hasan := "Hasan"
	f.people["t1"] = []card{{ID: "p1", X: 120, Name: &hasan, Initials: "H", Hue: 145}}
	a := testApp(t, f)
	a.settings.Server = f.URL
	a.start(f.token)
	a.openTree("t1", "Keluarga")
	a.loadPerson("p1")

	tt := ui.NewTester(a.view, 1200, 800)
	tt.Frame()
	if err := tt.Click("More"); err != nil {
		t.Fatal(err)
	}
	if err := tt.ChooseMenuItem("Copy ID"); err != nil {
		t.Fatalf("%v, menu %v", err, tt.Menu())
	}
	tt.Frame()
	if got := tt.Clipboard(); got != "p1" {
		t.Errorf("clipboard %q", got)
	}
}

// The account button opens its menu on a click, and Sign out works from it.
func TestAccountMenuSignOut(t *testing.T) {
	f := newFakeServer(t)
	a := testApp(t, f)
	a.settings.Server = f.URL
	a.start(f.token)
	tt := ui.NewTester(a.view, 1000, 700)
	tt.Frame()
	if err := tt.Click("Sign out"); err != nil {
		t.Fatal(err)
	}
	if err := tt.ChooseMenuItem("Sign out"); err != nil {
		t.Fatalf("%v, menu %v", err, tt.Menu())
	}
	tt.Frame()
	if a.screen != screenSignIn || f.signOuts != 1 {
		t.Errorf("screen %v, sign-outs %d", a.screen, f.signOuts)
	}
}
