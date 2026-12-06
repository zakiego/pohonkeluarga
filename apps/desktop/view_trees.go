package main

import (
	"github.com/egoist/mygo/ui"
)

// header is the web's AppHeader: 56px, border-b, the brand on the left, a
// title after a slash, and actions on the right.
func (a *app) header(c *ui.Context, title func(), actions func()) {
	k := tk(c)
	ui.Row(c).Height(56).AlignItems(ui.Center).Gap(8).PaddingX(16).Background(k.background).
		BorderWidth(0, 0, 1, 0).BorderColor(k.border).Children(func() {
		home := ui.ButtonBase(c).Row().AlignItems(ui.Center).Gap(8).Cursor(ui.CursorPointer).Label(tr("meta.app")).OnClick(func() {
			if a.screen != screenTrees {
				a.openTrees()
			}
		})
		home.Children(func() {
			brandMark(c)
			ui.Text(c, tr("meta.app")).FontSize(14).FontWeight(600).TextColor(k.foreground)
		})
		if title != nil {
			ui.Text(c, "/").FontSize(14).TextColor(k.mutedText.Alpha(0.6))
			ui.Row(c).AlignItems(ui.Center).Gap(6).Shrink(1).MinWidth(0).Children(title)
		}
		ui.Spacer(c)
		ui.Row(c).AlignItems(ui.Center).Gap(6).Children(func() {
			if actions != nil {
				actions()
			}
			a.accountMenu(c)
		})
	})
}

// accountMenu is the round account button with Sign out.
func (a *app) accountMenu(c *ui.Context) {
	k := tk(c)
	b := ui.ButtonBase(c.Key("account")).Size(32, 32).Radius(16).Center().Cursor(ui.CursorPointer).Label(tr("auth.signOut"))
	if b.Hovered() {
		b.Background(k.muted)
	}
	b.PopoverMenuButton(func(m *ui.Menu) {
		if m.Item(tr("auth.signOut")).Chosen() {
			a.signOut()
		}
	}, ui.PopoverMenuButtonOptions{At: ui.AnchorBottomEnd, Self: ui.AnchorTopEnd})
	b.Children(func() {
		ui.Icon(c, iconUser).Size(16, 16).TextColor(k.foreground)
	})
}

func (a *app) treesView(c *ui.Context) {
	k := tk(c)
	s := &a.trees
	ui.Column(c).Fill().Background(k.background).Children(func() {
		a.header(c, nil, nil)
		ui.Scroll(c).Grow(1).Children(func() {
			ui.Column(c).FillWidth().MaxWidth(768).AlignSelf(ui.Center).Gap(24).Padding(32, 16).Children(func() {
				ui.Row(c).AlignItems(ui.Center).Justify(ui.SpaceBetween).Gap(16).Children(func() {
					ui.Text(c, tr("trees.title")).FontSize(18).FontWeight(600).TextColor(k.foreground)
					if len(s.list) > 0 {
						button(c, tr("trees.new"), variantDefault, sizeSm, iconPlus).OnClick(func() { s.newOpen = true })
					}
				})
				switch {
				case s.err != "":
					alertError(c, s.err)
				case !s.loaded:
					ui.Row(c).Justify(ui.Center).Padding(48).Children(func() { ui.Spinner(c) })
				case len(s.list) == 0:
					ui.Column(c).AlignItems(ui.Center).Gap(16).PaddingY(64).Radius(12).Border(1, k.border).
						BorderStyle(ui.BorderDashed).Children(func() {
						ui.Column(c).AlignItems(ui.Center).Gap(8).Children(func() {
							ui.Box(c).Size(32, 32).Radius(8).Background(k.muted).Center().Children(func() {
								ui.Icon(c, iconTrees).Size(16, 16).TextColor(k.foreground)
							})
							ui.Text(c, tr("trees.emptyTitle")).FontSize(16).FontWeight(500).TextColor(k.foreground)
							ui.Text(c, tr("trees.emptyBody")).FontSize(14).TextColor(k.mutedText)
						})
						button(c, tr("trees.new"), variantDefault, sizeDefault, iconPlus).OnClick(func() { s.newOpen = true })
					})
				default:
					ui.Column(c).Gap(8).Children(func() {
						for _, t := range s.list {
							t := t
							item := ui.ButtonBase(c.Key("tree-"+t.ID)).Row().AlignItems(ui.Center).Gap(14).Padding(12, 16).
								Radius(8).Background(k.card).Border(1, k.border).Cursor(ui.CursorPointer).Label(t.Name).
								OnClick(func() { a.openTree(t.ID, t.Name) })
							if item.Hovered() {
								item.Background(k.muted.Alpha(0.5))
							}
							item.Children(func() {
								ui.Column(c).Grow(1).Gap(4).Children(func() {
									ui.Text(c, t.Name).FontSize(14).FontWeight(500).TextColor(k.foreground).SingleLine()
									ui.Text(c, tr("trees.people", "count", t.People)+" · "+tr("roles."+t.Role)).FontSize(14).TextColor(k.mutedText)
								})
								ui.Icon(c, iconChevronRight).Size(16, 16).TextColor(k.mutedText)
							})
						}
					})
				}
			})
		})
	})
	a.newTreeDialog(c)
}

func (a *app) newTreeDialog(c *ui.Context) {
	k := tk(c)
	s := &a.trees
	dialog(c, &s.newOpen, func() {
		ui.Text(c, tr("trees.new")).FontSize(16).FontWeight(500).TextColor(k.foreground)
		if textField(c, tr("trees.name"), &s.newName, tr("trees.namePlaceholder")).AutoFocus().MaxLength(80).Submitted() {
			a.createTree()
		}
		ui.Row(c).Justify(ui.End).Children(func() {
			b := button(c, tr("common.save"), variantDefault, sizeDefault, nil).OnClick(a.createTree)
			if s.saving || trimmed(s.newName) == "" {
				b.Disabled(true)
			}
		})
	})
}

// dialog is the web's Dialog: a card over the dimmed window.
func dialog(c *ui.Context, open *bool, fn func()) {
	k := tk(c)
	ui.Modal(c, open, func() {
		ui.Column(c).Width(400).Gap(16).Padding(16).Radius(12).Background(k.card).
			Border(1, k.foreground.Alpha(0.1)).Children(fn)
	})
}
