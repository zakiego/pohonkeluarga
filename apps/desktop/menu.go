package main

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/plugins/updater"
)

// The menu's own labels, in the language the web app picks the same way: the
// first of the system's languages we have, else Indonesian.
var menuLabels = map[string]map[string]string{
	"id": {"view": "Tampilan", "reload": "Muat Ulang", "back": "Kembali", "forward": "Maju", "signOut": "Keluar"},
	"en": {"view": "View", "reload": "Reload", "back": "Back", "forward": "Forward", "signOut": "Sign Out"},
}

func menuLanguage(preferred []string) string {
	for _, tag := range preferred {
		lang := strings.ToLower(strings.SplitN(strings.SplitN(tag, "-", 2)[0], "_", 2)[0])
		if _, ok := menuLabels[lang]; ok {
			return lang
		}
	}
	return "id"
}

func appMenu(d *Desktop) *mygo.Menu {
	l := menuLabels[menuLanguage(mygo.App.PreferredLanguages())]
	page := func(fn func(p *mygo.Page)) func(*mygo.MenuItem, *mygo.Window) {
		return func(*mygo.MenuItem, *mygo.Window) {
			if d.win != nil {
				fn(d.win.Page())
			}
		}
	}
	return mygo.NewMenu([]*mygo.MenuItem{
		{Label: "Pohon Keluarga", Submenu: []*mygo.MenuItem{
			{Role: mygo.RoleAbout},
			updater.MenuItem(),
			mygo.Separator(),
			{Label: l["signOut"], Click: func(*mygo.MenuItem, *mygo.Window) { go d.SignOut() }},
			mygo.Separator(),
			{Role: mygo.RoleServices},
			mygo.Separator(),
			{Role: mygo.RoleHide},
			{Role: mygo.RoleHideOthers},
			{Role: mygo.RoleUnhide},
			mygo.Separator(),
			{Role: mygo.RoleQuit},
		}},
		{Role: mygo.RoleEditMenu},
		{Label: l["view"], Submenu: []*mygo.MenuItem{
			{Label: l["reload"], Accelerator: "CmdOrCtrl+R", Click: page(func(p *mygo.Page) { p.Reload() })},
			{Label: l["back"], Accelerator: "CmdOrCtrl+[", Click: page(func(p *mygo.Page) { p.GoBack() })},
			{Label: l["forward"], Accelerator: "CmdOrCtrl+]", Click: page(func(p *mygo.Page) { p.GoForward() })},
			mygo.Separator(),
			{Role: mygo.RoleToggleFullScreen},
		}},
		{Role: mygo.RoleWindowMenu},
	})
}

// SignOut ends the session on the server, forgets it, and shows the sign-in
// screen.
func (d *Desktop) SignOut() {
	d.CancelSignIn()
	server := d.State().Server
	if cookies, err := mygo.Cookies.List(mygo.CookieFilter{URL: server + "/app"}); err == nil && len(cookies) > 0 {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if req, err := http.NewRequestWithContext(ctx, http.MethodPost, server+"/api/auth/sign-out", strings.NewReader("{}")); err == nil {
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Origin", server)
			for _, c := range cookies {
				req.AddCookie(&http.Cookie{Name: c.Name, Value: c.Value})
			}
			if resp, err := d.client.Do(req); err == nil {
				resp.Body.Close()
			}
		}
	}
	clearSession(server)
	if d.win != nil {
		_ = d.win.Page().LoadURL("/")
	}
}
