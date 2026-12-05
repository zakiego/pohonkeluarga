package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"time"

	"github.com/egoist/mygo/ui"
)

type screen int

const (
	screenSignIn screen = iota
	screenTrees
	screenTree
)

// app is the state the window shows. Views read it on the main thread;
// network work runs in goroutines and hands its result back through post.
type app struct {
	// post runs fn on the main thread and redraws: Window.Update in the app.
	// Tests leave async off, so work runs inline and in order.
	post  func(fn func())
	async bool

	client       *http.Client
	settingsPath string
	settings     settings
	api          *api
	openURL      func(url string)
	saveToken    func(server, token string) error
	deleteToken  func(server string)
	screen       screen

	signIn signInState
	trees  treesState
	tree   treeState
}

type signInState struct {
	server   string
	editing  bool
	pending  bool
	userCode string
	url      string
	err      string
	cancel   context.CancelFunc
}

type treesState struct {
	list    []treeSummary
	loaded  bool
	err     string
	newOpen bool
	newName string
	saving  bool
}

func newApp() *app {
	return &app{
		post:   func(fn func()) { fn() },
		client: &http.Client{Timeout: 30 * time.Second},
	}
}

// work runs job off the main thread, then done with its result on it.
func work[T any](a *app, job func(ctx context.Context) (T, error), done func(T, error)) {
	run := func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		v, err := job(ctx)
		a.post(func() {
			if errors.Is(err, errSignedOut) {
				a.signedOut()
				return
			}
			done(v, err)
		})
	}
	if a.async {
		go run()
	} else {
		run()
	}
}

// errorText is the message for an error a tool or the network returned.
func errorText(err error) string {
	var te toolError
	if errors.As(err, &te) {
		if _, ok := catalogs["en"]["errors."+te.code]; ok {
			return tr("errors." + te.code)
		}
	}
	return tr("errors.generic")
}

// start opens the trees when a session is kept, else the sign-in screen.
func (a *app) start(token string) {
	a.signIn.server = a.settings.Server
	if a.signIn.server == "" {
		a.signIn.server = defaultServer
	}
	if token != "" && a.settings.Server != "" {
		a.api = &api{client: a.client, server: a.settings.Server, token: token}
		a.openTrees()
		return
	}
	a.screen = screenSignIn
}

// beginSignIn asks the server for a code, opens the approval page in the
// browser and waits for the person to approve it there.
func (a *app) beginSignIn() {
	server, err := normalizeServer(a.signIn.server)
	if err != nil {
		a.signIn.err = tr("desktop.errors.invalid_server")
		return
	}
	a.cancelSignIn()
	a.signIn.pending, a.signIn.err = true, ""
	ctx, cancel := context.WithCancel(context.Background())
	a.signIn.cancel = cancel
	work(a, func(c context.Context) (deviceCode, error) {
		c, stop := context.WithTimeout(ctx, 15*time.Second)
		defer stop()
		return requestCode(c, a.client, server)
	}, func(dc deviceCode, err error) {
		a.signIn.pending = false
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			if errors.Is(err, errOutdated) {
				a.signIn.err = tr("desktop.errors.outdated_server")
			} else {
				log.Printf("sign in: %v", err)
				a.signIn.err = tr("desktop.errors.unreachable")
			}
			return
		}
		a.signIn.server, a.signIn.editing = server, false
		a.signIn.userCode, a.signIn.url = dc.UserCode, dc.VerificationURIComplete
		if a.openURL != nil {
			a.openURL(dc.VerificationURIComplete)
		}
		work(a, func(context.Context) (string, error) {
			return pollToken(ctx, a.client, server, dc)
		}, func(token string, err error) {
			if ctx.Err() != nil {
				return
			}
			a.signIn.userCode, a.signIn.url = "", ""
			switch {
			case errors.Is(err, errDenied):
				a.signIn.err = tr("desktop.errors.denied")
			case errors.Is(err, errExpired):
				a.signIn.err = tr("desktop.errors.expired")
			case err != nil:
				log.Printf("sign in: %v", err)
				a.signIn.err = tr("errors.generic")
			default:
				a.signedIn(server, token)
			}
		})
	})
}

func (a *app) cancelSignIn() {
	if a.signIn.cancel != nil {
		a.signIn.cancel()
		a.signIn.cancel = nil
	}
	a.signIn.userCode, a.signIn.url, a.signIn.pending = "", "", false
}

func (a *app) signedIn(server, token string) {
	a.settings.Server = server
	if a.settingsPath != "" {
		if err := saveSettings(a.settingsPath, a.settings); err != nil {
			log.Printf("save settings: %v", err)
		}
	}
	if a.saveToken != nil {
		if err := a.saveToken(server, token); err != nil {
			log.Printf("keep token: %v", err)
		}
	}
	a.api = &api{client: a.client, server: server, token: token}
	a.openTrees()
}

// signOut ends the session on the server and forgets it here.
func (a *app) signOut() {
	if a.api != nil {
		api := a.api
		work(a, func(ctx context.Context) (struct{}, error) {
			api.signOut(ctx)
			return struct{}{}, nil
		}, func(struct{}, error) {})
	}
	a.signedOut()
}

// signedOut forgets the session: signed out here, elsewhere, or expired.
func (a *app) signedOut() {
	if a.api != nil && a.deleteToken != nil {
		a.deleteToken(a.api.server)
	}
	a.api = nil
	a.trees = treesState{}
	a.tree = treeState{}
	a.screen = screenSignIn
}

func (a *app) openTrees() {
	a.screen = screenTrees
	a.trees.err = ""
	api := a.api
	work(a, func(ctx context.Context) ([]treeSummary, error) {
		var out struct {
			Trees []treeSummary `json:"trees"`
		}
		err := api.call(ctx, "list_trees", map[string]any{}, &out)
		return out.Trees, err
	}, func(list []treeSummary, err error) {
		a.trees.loaded = true
		if err != nil {
			a.trees.err = errorText(err)
			return
		}
		a.trees.list = list
	})
}

func (a *app) createTree() {
	name := trimmed(a.trees.newName)
	if name == "" || a.trees.saving {
		return
	}
	a.trees.saving = true
	api := a.api
	work(a, func(ctx context.Context) (string, error) {
		var out struct {
			ID string `json:"id"`
		}
		err := api.call(ctx, "create_tree", map[string]any{"name": name}, &out)
		return out.ID, err
	}, func(id string, err error) {
		a.trees.saving = false
		if err != nil {
			a.trees.err = errorText(err)
			return
		}
		a.trees.newOpen, a.trees.newName = false, ""
		a.openTree(id, name)
	})
}

// view picks the screen.
func (a *app) view(c *ui.Context) {
	applyTheme(c)
	switch a.screen {
	case screenSignIn:
		a.signInView(c)
	case screenTrees:
		a.treesView(c)
	case screenTree:
		a.treeView(c)
	}
}
