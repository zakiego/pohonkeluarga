package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"strings"
)

// The web app's messages, exported by scripts/messages.ts. The desktop shows
// the same words in the same two languages.

//go:embed messages.json
var messagesJSON []byte

var catalogs map[string]map[string]string

func init() {
	if err := json.Unmarshal(messagesJSON, &catalogs); err != nil {
		panic(err)
	}
}

// pickLocale is how the web app picks a language: the first of the system's
// languages it has, else Indonesian.
func pickLocale(preferred []string) string {
	for _, tag := range preferred {
		lang := strings.ToLower(strings.SplitN(strings.SplitN(tag, "-", 2)[0], "_", 2)[0])
		if _, ok := catalogs[lang]; ok {
			return lang
		}
	}
	return "id"
}

// locale is the language of the app, set once at launch.
var locale = "id"

// tr says a message in the app's language, with its {params} filled in.
// Params come in pairs: name, value.
func tr(key string, params ...any) string {
	msg, ok := catalogs[locale][key]
	if !ok {
		msg, ok = catalogs["id"][key]
	}
	if !ok {
		return key
	}
	values := map[string]string{}
	for i := 0; i+1 < len(params); i += 2 {
		values[fmt.Sprint(params[i])] = fmt.Sprint(params[i+1])
	}
	return format(msg, values)
}

// format fills {name} and {name, plural, one {…} other {…}}, with # for the
// number, the forms the messages use.
func format(msg string, values map[string]string) string {
	var b strings.Builder
	for i := 0; i < len(msg); {
		if msg[i] != '{' {
			b.WriteByte(msg[i])
			i++
			continue
		}
		end := matchBrace(msg, i)
		if end < 0 {
			b.WriteString(msg[i:])
			break
		}
		b.WriteString(placeholder(msg[i+1:end], values))
		i = end + 1
	}
	return b.String()
}

func matchBrace(s string, open int) int {
	depth := 0
	for i := open; i < len(s); i++ {
		switch s[i] {
		case '{':
			depth++
		case '}':
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}

func placeholder(body string, values map[string]string) string {
	parts := strings.SplitN(body, ",", 3)
	name := strings.TrimSpace(parts[0])
	value := values[name]
	if len(parts) < 3 || strings.TrimSpace(parts[1]) != "plural" {
		return value
	}
	forms := map[string]string{}
	rest := parts[2]
	for {
		open := strings.IndexByte(rest, '{')
		if open < 0 {
			break
		}
		end := matchBrace(rest, open)
		if end < 0 {
			break
		}
		forms[strings.TrimSpace(rest[:open])] = rest[open+1 : end]
		rest = rest[end+1:]
	}
	form, ok := forms["="+value]
	if !ok && value == "1" && locale == "en" {
		form, ok = forms["one"]
	}
	if !ok {
		form = forms["other"]
	}
	return strings.ReplaceAll(format(form, values), "#", value)
}
