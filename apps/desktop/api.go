package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync/atomic"
)

// The app reads and changes trees through the server's MCP endpoint, the same
// tools agents use, with the session token from the device flow. The server
// checks access and the family rules there, as for the web app.

// errSignedOut is a token the server no longer takes: signed out elsewhere,
// or expired.
var errSignedOut = errors.New("signed_out")

// toolError is a tool's own error, like "forbidden" or "cycle", which the
// messages name under "errors.".
type toolError struct{ code string }

func (e toolError) Error() string { return e.code }

type api struct {
	client *http.Client
	server string
	token  string
}

var rpcID atomic.Int64

// call runs a tool and decodes its structured result into out.
func (a *api) call(ctx context.Context, tool string, args any, out any) error {
	body, err := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      rpcID.Add(1),
		"method":  "tools/call",
		"params":  map[string]any{"name": tool, "arguments": args},
	})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.server+"/api/mcp", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+a.token)
	resp, err := a.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized {
		return errSignedOut
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("%s: %s", tool, resp.Status)
	}
	var answer struct {
		Result struct {
			IsError           bool                    `json:"isError"`
			Content           []struct{ Text string } `json:"content"`
			StructuredContent json.RawMessage         `json:"structuredContent"`
		} `json:"result"`
		Error *struct{ Message string } `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&answer); err != nil {
		return err
	}
	if answer.Error != nil {
		return fmt.Errorf("%s: %s", tool, answer.Error.Message)
	}
	if answer.Result.IsError {
		text := ""
		if len(answer.Result.Content) > 0 {
			text = answer.Result.Content[0].Text
		}
		code, _, _ := strings.Cut(text, ":")
		return toolError{code: strings.TrimSpace(code)}
	}
	if out == nil {
		return nil
	}
	return json.Unmarshal(answer.Result.StructuredContent, out)
}

// signOut ends the session on the server. Errors don't matter: the app
// forgets the token either way.
func (a *api) signOut(ctx context.Context) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.server+"/api/auth/desktop/sign-out", strings.NewReader("{}"))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+a.token)
	if resp, err := a.client.Do(req); err == nil {
		resp.Body.Close()
	}
}

// The shapes of the tools' results.

type treeSummary struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Role   string `json:"role"`
	People int    `json:"people"`
}

type relation struct {
	EN string `json:"en"`
	ID string `json:"id"`
}

func (r *relation) text() string {
	if r == nil {
		return ""
	}
	if locale == "en" {
		return r.EN
	}
	return r.ID
}

type card struct {
	ID       string    `json:"id"`
	X        float32   `json:"x"`
	Y        float32   `json:"y"`
	Depth    int       `json:"depth"`
	Name     *string   `json:"name"`
	Nickname *string   `json:"nickname"`
	Initials string    `json:"initials"`
	Hue      float32   `json:"hue"`
	Gender   string    `json:"gender"`
	Deceased bool      `json:"deceased"`
	Lifespan string    `json:"lifespan"`
	Relation *relation `json:"relation"`
}

// label is what the card says: the name, or "Unknown".
func (c card) label() string {
	if c.Name == nil {
		return tr("person.unnamed")
	}
	return *c.Name
}

// branchItem is a side of the family the View menu offers.
type branchItem struct {
	ID    string            `json:"id"`
	Label map[string]string `json:"label"`
	Hint  map[string]string `json:"hint"`
}

func localized(m map[string]string) string {
	if v, ok := m[locale]; ok {
		return v
	}
	return m["id"]
}

type line struct {
	D    string `json:"d"`
	Kind string `json:"kind"`
	// A link to someone drawn elsewhere, drawn lighter.
	Far bool `json:"far"`
}

type knot struct {
	X     float32 `json:"x"`
	Y     float32 `json:"y"`
	Ended bool    `json:"ended"`
}

type treeView struct {
	Tree struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	} `json:"tree"`
	Role     string       `json:"role"`
	People   int          `json:"people"`
	FocusID  string       `json:"focus_id"`
	Branch   string       `json:"branch"`
	Branches []branchItem `json:"branches"`
	Card     struct {
		Width  float32 `json:"width"`
		Height float32 `json:"height"`
		RowGap float32 `json:"rowGap"`
	} `json:"card"`
	Width  float32 `json:"width"`
	Height float32 `json:"height"`
	Depths int     `json:"depths"`
	Cards  []card  `json:"cards"`
	Lines  []line  `json:"lines"`
	Knots  []knot  `json:"knots"`
}

type person struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	Nicknames  []string `json:"nicknames"`
	Gender     string   `json:"gender"`
	BirthDate  *string  `json:"birthDate"`
	BirthOrder *int     `json:"birthOrder"`
	BirthPlace *string  `json:"birthPlace"`
	Deceased   bool     `json:"deceased"`
	DeathDate  *string  `json:"deathDate"`
	DeathPlace *string  `json:"deathPlace"`
	Notes      *string  `json:"notes"`
}

type relative struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Nicknames []string  `json:"nicknames"`
	Relation  *relation `json:"relation"`
}

func (r relative) label() string {
	if n := strings.TrimSpace(r.Name); n != "" {
		return n
	}
	if len(r.Nicknames) > 0 && strings.TrimSpace(r.Nicknames[0]) != "" {
		return r.Nicknames[0]
	}
	return tr("person.unnamed")
}

type personDetail struct {
	Person   person     `json:"person"`
	Parents  []relative `json:"parents"`
	Partners []relative `json:"partners"`
	Children []relative `json:"children"`
	Siblings []relative `json:"siblings"`
}

func str(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
