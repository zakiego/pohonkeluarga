package main

import (
	"errors"
	"log"
	"path/filepath"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/plugins/updater"
	"github.com/egoist/mygo/ui"
)

// The session token lives in the system's credential store (the login
// Keychain on macOS), one per server.
func tokenKey(server string) string { return "session:" + server }

// secrets is the credential store, a variable so a local check can swap it.
var secrets = struct {
	get func(key string) ([]byte, error)
	set func(key string, value []byte) error
	del func(key string) error
}{mygo.Secrets.Get, mygo.Secrets.Set, mygo.Secrets.Delete}

func main() {
	mygo.Use(updater.Plugin)

	a := newApp()
	a.async = true
	a.openURL = func(url string) { go func() { _ = mygo.Shell.OpenExternal(url) }() }
	a.saveToken = func(server, token string) error { return secrets.set(tokenKey(server), []byte(token)) }
	a.deleteToken = func(server string) { _ = secrets.del(tokenKey(server)) }

	mygo.App.WhenReady(func() {
		locale = pickLocale(mygo.App.PreferredLanguages())
		dir, err := mygo.App.Path(mygo.PathUserData)
		if err != nil {
			log.Printf("user data: %v", err)
		}
		a.settingsPath = filepath.Join(dir, "settings.json")
		a.settings = loadSettings(a.settingsPath)
		token := ""
		if a.settings.Server != "" {
			b, err := secrets.get(tokenKey(a.settings.Server))
			if err == nil {
				token = string(b)
			} else if !errors.Is(err, mygo.ErrSecretNotFound) {
				log.Printf("token: %v", err)
			}
		}
		a.start(token)

		mygo.App.SetMenu(appMenu(a))
		win := mygo.NewWindow(mygo.WindowOptions{
			Title:     "Pohon Keluarga",
			Width:     1200,
			Height:    800,
			MinWidth:  640,
			MinHeight: 480,
			StateKey:  "main",
			Content:   ui.View(a.view),
		})
		a.post = win.Update
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}

// appMenu is the app's menu bar, in the app's language for its own items.
func appMenu(a *app) *mygo.Menu {
	return mygo.NewMenu([]*mygo.MenuItem{
		{Label: "Pohon Keluarga", Submenu: []*mygo.MenuItem{
			{Role: mygo.RoleAbout},
			updater.MenuItem(),
			mygo.Separator(),
			{Label: tr("auth.signOut"), Click: func(*mygo.MenuItem, *mygo.Window) { a.post(a.signOut) }},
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
		{Role: mygo.RoleViewMenu},
		{Role: mygo.RoleWindowMenu},
	})
}
