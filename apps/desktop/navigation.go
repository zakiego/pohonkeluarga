package main

import (
	"net/url"
	"strings"
)

// What the window does with a navigation of the web app.
type navAction int

const (
	navAllow    navAction = iota // stay in the window
	navSignIn                    // the web app wants a sign-in: show the app's own sign-in screen
	navExternal                  // open in the default browser
)

// classifyNavigation keeps the window on the web app of server. Its sign-in
// pages give way to the desktop sign-in, and the landing page, the docs and
// other sites open in the browser.
func classifyNavigation(server, raw string) navAction {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return navAllow // the app's own pages, about:blank and the like
	}
	if server == "" || u.Scheme+"://"+strings.ToLower(u.Host) != server {
		return navExternal
	}
	path := strings.TrimSuffix(u.Path, "/")
	switch {
	case path == "/login" || path == "/signup":
		return navSignIn
	case path == "/app" || strings.HasPrefix(path, "/app/"),
		path == "/device",
		strings.HasPrefix(path, "/invite/"),
		strings.HasPrefix(path, "/api/"):
		return navAllow
	}
	return navExternal
}

// signInRedirectScript runs in every page before its own scripts. A page the
// server sends to /login, or a client-side route change to it (signing out,
// an expired session), becomes a real navigation, which OnWillNavigate sees.
// The from=desktop marker stops a loop if the navigation isn't caught.
const signInRedirectScript = `(() => {
  if (location.protocol !== "http:" && location.protocol !== "https:") return;
  const check = () => {
    if (/^\/(login|signup)\/?$/.test(location.pathname) && !location.search.includes("from=desktop")) {
      location.replace("/login?from=desktop");
    }
  };
  for (const name of ["pushState", "replaceState"]) {
    const original = history[name];
    history[name] = function (...args) {
      const result = original.apply(this, args);
      check();
      return result;
    };
  }
  addEventListener("popstate", check);
  check();
})();`
