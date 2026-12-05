package main

import (
	"strings"

	"github.com/egoist/mygo/ui"
)

func trimmed(s string) string { return strings.TrimSpace(s) }

// formatCode shows an 8-character code as ABCD-EFGH, as the web's /device does.
func formatCode(code string) string {
	if len(code) == 8 {
		return code[:4] + "-" + code[4:]
	}
	return code
}

// centered is the web's sign-in layout: a column of 384px in the middle.
func centered(c *ui.Context, fn func()) {
	ui.Column(c).Fill().Center().Padding(40, 16).Background(tk(c).background).Children(func() {
		ui.Column(c).Width(384).Gap(24).Children(func() {
			ui.Row(c).AlignSelf(ui.Center).AlignItems(ui.Center).Gap(8).Children(func() {
				brandMark(c)
				ui.Text(c, tr("meta.app")).FontSize(14).FontWeight(600).TextColor(tk(c).foreground)
			})
			fn()
		})
	})
}

func (a *app) signInView(c *ui.Context) {
	k := tk(c)
	s := &a.signIn
	centered(c, func() {
		cardBox(c).Gap(16).Children(func() {
			if s.userCode != "" {
				cardHeader(c, tr("desktop.waitingTitle"), tr("desktop.waitingBody"))
				ui.Column(c).Gap(12).PaddingX(16).Children(func() {
					ui.Box(c).Radius(8).Background(k.muted).PaddingY(12).Center().Children(func() {
						ui.Text(c, formatCode(s.userCode)).Font("monospace").FontSize(24).FontWeight(600).
							LetterSpacing(2.4).TextColor(k.foreground).Label(tr("device.code"))
					})
					ui.Row(c).Justify(ui.Center).AlignItems(ui.Center).Gap(8).Children(func() {
						ui.Spinner(c).Size(16, 16)
						ui.Text(c, tr("desktop.waiting")).FontSize(14).TextColor(k.mutedText)
					})
				})
				cardFooter(c).Children(func() {
					button(c, tr("common.cancel"), variantOutline, sizeDefault, nil).Grow(1).OnClick(a.cancelSignIn)
					button(c, tr("desktop.reopen"), variantSecondary, sizeDefault, nil).Grow(1).OnClick(func() {
						if a.openURL != nil && s.url != "" {
							a.openURL(s.url)
						}
					})
				})
				return
			}
			cardHeader(c, tr("desktop.signInTitle"), tr("desktop.signInBody"))
			ui.Column(c).Gap(16).PaddingX(16).Children(func() {
				if s.err != "" {
					alertError(c, s.err)
				}
				if s.editing {
					if textField(c, tr("desktop.server"), &s.server, defaultServer).AutoFocus().Submitted() {
						a.beginSignIn()
					}
				}
				b := button(c, tr("desktop.signIn"), variantDefault, sizeDefault, nil).FillWidth()
				if s.pending || trimmed(s.server) == "" {
					b.Disabled(true)
				}
				b.OnClick(a.beginSignIn)
			})
			if !s.editing {
				cardFooter(c).Justify(ui.Center).Gap(4).Children(func() {
					host := strings.TrimPrefix(strings.TrimPrefix(s.server, "https://"), "http://")
					ui.Text(c, host).FontSize(14).TextColor(k.mutedText).SingleLine()
					change := ui.ButtonBase(c).Label(tr("desktop.changeServer")).Cursor(ui.CursorPointer).OnClick(func() { s.editing = true })
					change.Children(func() {
						t := ui.Text(c, tr("desktop.changeServer")).FontSize(14).FontWeight(500).TextColor(k.foreground)
						if change.Hovered() {
							t.Underline()
						}
					})
				})
			} else {
				ui.Box(c).Height(0)
			}
		})
	})
}
