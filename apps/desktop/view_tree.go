package main

import (
	"context"
	"math"
	"strings"

	"github.com/egoist/mygo/ui"
)

const (
	minZoom = 0.25
	maxZoom = 1.6
	// The dot grid of the web's .tree-dots, in tree units.
	dotCell = 24
)

type treeState struct {
	id, name string
	view     *treeView
	loading  bool
	err      string
	focus    string

	// The canvas shows the tree at pan + point*zoom.
	pan    ui.Point
	zoom   float32
	placed bool
	canvas ui.Handle

	// The View menu: the side of the family and what the cards show.
	viewOpen  bool
	branch    string
	former    bool
	hideKin   bool
	hideYears bool

	selected  string
	detail    *personDetail
	detailErr string

	form personForm
}

func (a *app) openTree(id, name string) {
	a.screen = screenTree
	a.tree = treeState{id: id, name: name, zoom: 1, loading: true, former: true}
	a.loadTree()
}

// loadTree asks the server for the tree laid out around the focus, the same
// layout the web canvas draws.
func (a *app) loadTree() {
	api, id, focus := a.api, a.tree.id, a.tree.focus
	a.tree.loading = true
	args := map[string]any{"tree_id": id, "former_partners": a.tree.former}
	if focus != "" {
		args["focus_person_id"] = focus
	}
	if a.tree.branch != "" {
		args["branch"] = a.tree.branch
	}
	work(a, func(ctx context.Context) (*treeView, error) {
		var v treeView
		err := api.call(ctx, "get_tree_view", args, &v)
		return &v, err
	}, func(v *treeView, err error) {
		if a.tree.id != id {
			return // another tree opened meanwhile
		}
		a.tree.loading = false
		if err != nil {
			a.tree.err = errorText(err)
			return
		}
		a.tree.err = ""
		focusMoved := a.tree.view == nil || a.tree.view.FocusID != v.FocusID || a.tree.view.Branch != v.Branch
		a.tree.view, a.tree.name, a.tree.focus, a.tree.branch = v, v.Tree.Name, v.FocusID, v.Branch
		if focusMoved {
			a.tree.placed = false
		}
		if a.tree.selected != "" {
			a.loadPerson(a.tree.selected)
		}
	})
}

func (a *app) loadPerson(personID string) {
	api, id := a.api, a.tree.id
	a.tree.selected, a.tree.detailErr = personID, ""
	if a.tree.detail != nil && a.tree.detail.Person.ID != personID {
		a.tree.detail = nil
	}
	work(a, func(ctx context.Context) (*personDetail, error) {
		var d personDetail
		err := api.call(ctx, "get_person", map[string]any{"tree_id": id, "person_id": personID}, &d)
		return &d, err
	}, func(d *personDetail, err error) {
		if a.tree.selected != personID {
			return
		}
		if err != nil {
			a.tree.detailErr = errorText(err)
			return
		}
		a.tree.detail = d
	})
}

func (a *app) canEdit() bool {
	return a.tree.view != nil && a.tree.view.Role != "viewer"
}

func (a *app) cardByID(id string) *card {
	if a.tree.view == nil {
		return nil
	}
	for i := range a.tree.view.Cards {
		if a.tree.view.Cards[i].ID == id {
			return &a.tree.view.Cards[i]
		}
	}
	return nil
}

// center puts a card in the middle of the canvas at the current zoom.
func (a *app) center(id string, size ui.Rect) {
	v, cd := a.tree.view, a.cardByID(id)
	if v == nil || cd == nil || size.W == 0 {
		return
	}
	// As the web canvas: across the middle, a third of the way down.
	z := a.tree.zoom
	a.tree.pan = ui.Point{
		X: size.W/2 - (cd.X+v.Card.Width/2)*z,
		Y: size.H/3 - (cd.Y+v.Card.Height/2)*z,
	}
}

// fit shows the whole tree, never larger than its real size.
func (a *app) fit(size ui.Rect) {
	v := a.tree.view
	if v == nil || size.W == 0 || v.Width == 0 {
		return
	}
	// The web canvas's fit: room for the controls, the top 40px down.
	z := min((size.W-32)/v.Width, (size.H-120)/max(v.Height, 1), 1)
	z = float32(math.Max(minZoom, float64(z)))
	a.tree.zoom = z
	a.tree.pan = ui.Point{X: (size.W - v.Width*z) / 2, Y: 40}
}

// zoomAt zooms by f around a point of the canvas, which stays where it is.
func (a *app) zoomAt(px, py, f float32) {
	z := a.tree.zoom
	nz := float32(math.Min(maxZoom, math.Max(minZoom, float64(z*f))))
	r := nz / z
	a.tree.pan = ui.Point{X: px - (px-a.tree.pan.X)*r, Y: py - (py-a.tree.pan.Y)*r}
	a.tree.zoom = nz
}

func (a *app) treeView(c *ui.Context) {
	k := tk(c)
	s := &a.tree
	ui.Column(c).Fill().Background(k.background).Children(func() {
		a.header(c, func() {
			ui.Text(c, s.name).FontSize(14).FontWeight(600).TextColor(k.foreground).SingleLine().Shrink(1)
			if s.view != nil {
				ui.Text(c, "· "+tr("trees.people", "count", s.view.People)).FontSize(14).TextColor(k.mutedText).SingleLine()
			}
		}, func() {
			if a.api != nil {
				button(c, tr("sharing.title"), variantGhost, sizeSm, iconUsers).OnClick(func() {
					if a.openURL != nil {
						a.openURL(a.api.server + "/app/t/" + s.id + "/members")
					}
				})
			}
			if a.canEdit() && s.view != nil && s.view.People > 0 {
				button(c, tr("person.add"), variantDefault, sizeSm, iconPlus).OnClick(func() { a.openForm(formNew, "", "") })
			}
		})
		ui.Row(c).Grow(1).AlignItems(ui.Stretch).Children(func() {
			a.canvasView(c)
			if s.selected != "" {
				a.personPanel(c)
			}
		})
	})
	a.formDialog(c)
}

func (a *app) canvasView(c *ui.Context) {
	k := tk(c)
	s := &a.tree
	canvas := ui.Box(c.Key("canvas")).Grow(1).Clip().Background(k.background).Bind(&s.canvas).
		Label(tr("tree.canvasLabel")).Focusable().TabStop(false)
	size := s.canvas.Bounds(c)
	v := s.view

	if v != nil && !s.placed && size.W > 0 {
		if v.FocusID != "" {
			a.center(v.FocusID, size)
		}
		s.placed = true
	}
	if dx, dy, held := canvas.Dragged(); held {
		s.pan.X += dx
		s.pan.Y += dy
		canvas.Cursor(ui.CursorGrabbing)
	} else {
		canvas.Cursor(ui.CursorGrab)
	}
	canvas.HandleInput(func(ev ui.InputEvent) bool {
		switch {
		case ev.Kind == ui.InputZoom:
			a.zoomAt(ev.X, ev.Y, ev.Scale)
		case ev.Kind == ui.InputScroll && !ev.Precise:
			if ev.DY < 0 {
				a.zoomAt(ev.X, ev.Y, 1.25)
			} else if ev.DY > 0 {
				a.zoomAt(ev.X, ev.Y, 0.8)
			}
		case ev.Kind == ui.InputScroll:
			s.pan.X -= ev.DX
			s.pan.Y -= ev.DY
		default:
			return false
		}
		return true
	})
	if canvas.Shortcut(0, ui.KeyEqual) || canvas.Shortcut(ui.Shift, ui.KeyEqual) {
		a.zoomAt(size.W/2, size.H/2, 1.25)
	}
	if canvas.Shortcut(0, ui.KeyMinus) {
		a.zoomAt(size.W/2, size.H/2, 0.8)
	}

	// The dot grid, panning and zooming with the tree.
	dot := k.foreground.Alpha(0.16)
	if c.Theme().Dark {
		dot = ui.Oklch(1, 0, 0).Alpha(0.14)
	}
	pan, zoom := s.pan, s.zoom
	canvas.Draw(func(p *ui.Painter, r ui.Rect) {
		cell := dotCell * zoom
		if cell < 8 {
			cell *= 2
		}
		ox := float32(math.Mod(float64(pan.X), float64(cell)))
		oy := float32(math.Mod(float64(pan.Y), float64(cell)))
		for y := r.Y + oy; y < r.Y+r.H; y += cell {
			for x := r.X + ox; x < r.X+r.W; x += cell {
				p.Fill(ui.Rect{X: x - 1.1, Y: y - 1.1, W: 2.2, H: 2.2}, dot, 1.1)
			}
		}
	})

	canvas.Children(func() {
		switch {
		case s.err != "" && v == nil:
			ui.Column(c).Absolute().Left(0).Top(0).Right(0).Bottom(0).Center().Gap(12).Children(func() {
				ui.Text(c, s.err).FontSize(14).TextColor(k.mutedText)
				button(c, tr("desktop.retry"), variantOutline, sizeDefault, nil).OnClick(a.loadTree)
			})
		case v == nil:
			ui.Column(c).Absolute().Left(0).Top(0).Right(0).Bottom(0).Center().Children(func() { ui.Spinner(c) })
		case v.FocusID == "":
			a.emptyTree(c)
		default:
			a.treeLayer(c, v)
			a.canvasControls(c, size)
			a.viewMenu(c, v)
		}
	})
}

func (a *app) emptyTree(c *ui.Context) {
	k := tk(c)
	ui.Column(c).Absolute().Left(0).Top(0).Right(0).Bottom(0).Center().Gap(16).Children(func() {
		if a.canEdit() {
			ui.Text(c, tr("tree.emptyTitle")).FontSize(16).FontWeight(500).TextColor(k.foreground)
			button(c, tr("person.addFirst"), variantDefault, sizeDefault, iconPlus).OnClick(func() { a.openForm(formNew, "", "") })
		} else {
			ui.Text(c, tr("tree.emptyViewer")).FontSize(16).FontWeight(500).TextColor(k.foreground)
		}
	})
}

// strokeOf is the web canvas's stroke for a line: lighter for a far line.
func strokeOf(k tokens, kind string, far bool) (ui.Color, float32, bool) {
	if kind == "partner" {
		return k.foreground.Alpha(0.45), 1.5, false
	}
	if far {
		return k.primary.Alpha(0.4), 1.5, kind != "biological"
	}
	return k.primary.Alpha(0.75), 2, kind != "biological"
}

// treeLayer is the web canvas's layer: generation labels, lines, partner
// knots and the cards, moved and scaled as one.
func (a *app) treeLayer(c *ui.Context, v *treeView) {
	k := tk(c)
	s := &a.tree
	paths := make([]*ui.Path, len(v.Lines))
	for i, l := range v.Lines {
		if p, err := ui.ParsePath(l.D); err == nil {
			paths[i] = p
		}
	}
	layer := ui.Box(c.Key("layer")).Absolute().Left(0).Top(0).Size(v.Width, v.Height).TransformOrigin(0, 0).
		Transform(ui.Scaling(s.zoom, s.zoom).Then(ui.Translation(s.pan.X, s.pan.Y)))
	layer.Draw(func(p *ui.Painter, r ui.Rect) {
		for i, path := range paths {
			if path == nil {
				continue
			}
			color, width, dashed := strokeOf(k, v.Lines[i].Kind, v.Lines[i].Far)
			p.Transform(ui.Translation(r.X, r.Y), 0, 0, func() {
				if dashed {
					p.StrokePath(path.Dash(0, 5, 5), width, color)
				} else {
					p.StrokePath(path, width, color)
				}
			})
		}
	})
	layer.Children(func() {
		for d := 0; d < v.Depths; d++ {
			top := float32(d)*(v.Card.Height+v.Card.RowGap) + v.Card.Height/2 - 8
			ui.Text(c, tr("tree.generation", "n", d+1)).Absolute().Left(0).Top(top).
				FontSize(12).FontWeight(500).TextColor(k.mutedText).SingleLine()
		}
		for i, kn := range v.Knots {
			ended := kn.Ended
			ui.Box(c.Key(i)).Absolute().Left(kn.X-10).Top(kn.Y-10).Size(20, 20).Radius(10).Background(k.card).
				Border(1, k.foreground.Alpha(0.15)).Draw(func(p *ui.Painter, r ui.Rect) {
				color := k.mutedText
				if ended {
					color = color.Alpha(0.4)
				}
				scale := float32(12) / 24
				p.Transform(ui.Scaling(scale, scale).Then(ui.Translation(r.X+4, r.Y+4)), 0, 0, func() {
					if ended {
						p.StrokePath(heartPath, 2/scale*0.5, color)
					} else {
						p.FillPath(heartPath, color)
						p.StrokePath(heartPath, 2/scale*0.5, color)
					}
				})
			})
		}
		for _, cd := range v.Cards {
			a.personCard(c, v, cd)
		}
	})
}

// personCard is the web's tree card: 184 by 60, avatar, name and a line of
// nickname, relation and years.
func (a *app) personCard(c *ui.Context, v *treeView, cd card) {
	k := tk(c)
	s := &a.tree
	id := cd.ID
	b := ui.ButtonBase(c.Key("card-"+id)).Absolute().Left(cd.X).Top(cd.Y).Size(v.Card.Width, v.Card.Height).
		Row().AlignItems(ui.Center).Gap(10).PaddingX(10).Radius(12).Background(k.card).
		Shadow(0, 1, 2, 0, ui.RGBA(0, 0, 0, 0.05)).Cursor(ui.CursorPointer).Label(cd.label()).
		OnClick(func() { a.loadPerson(id) })
	ring, width := k.foreground.Alpha(0.1), float32(1)
	if b.Hovered() {
		ring = k.foreground.Alpha(0.25)
	}
	switch {
	case id == v.FocusID:
		ring, width = k.primary, 2
	case id == s.selected:
		ring, width = k.foreground.Alpha(0.4), 2
	}
	b.Border(width, ring)
	b.Children(func() {
		avatar(c, cd.Initials, cd.Hue, cd.Deceased, 32)
		ui.Column(c).Grow(1).Shrink(1).MinWidth(0).Children(func() {
			name := ui.Text(c, cd.label()).FontSize(13).FontWeight(500).TextColor(k.foreground).SingleLine()
			if cd.Name == nil {
				name.FontWeight(400).TextColor(k.mutedText)
			}
			var bits []string
			if cd.Nickname != nil && *cd.Nickname != "" {
				bits = append(bits, "“"+*cd.Nickname+"”")
			}
			if r := cd.Relation.text(); r != "" && !s.hideKin {
				bits = append(bits, r)
			}
			if cd.Lifespan != "" && !s.hideYears {
				bits = append(bits, cd.Lifespan)
			}
			if len(bits) > 0 {
				ui.Text(c, strings.Join(bits, " · ")).FontSize(12).TextColor(k.mutedText).SingleLine()
			}
		})
	})
}

// canvasControls are the legend and the zoom buttons along the bottom.
func (a *app) canvasControls(c *ui.Context, size ui.Rect) {
	k := tk(c)
	ui.Row(c).Absolute().Left(12).Right(12).Bottom(12).AlignItems(ui.End).Justify(ui.SpaceBetween).Gap(12).PassThrough().Children(func() {
		ui.Row(c).AlignItems(ui.Center).Gap(12).Padding(6, 10).Radius(8).Background(k.card).
			Border(1, k.foreground.Alpha(0.1)).Shadow(0, 1, 2, 0, ui.RGBA(0, 0, 0, 0.05)).Children(func() {
			legend := func(kind, label string) {
				ui.Row(c).AlignItems(ui.Center).Gap(6).Children(func() {
					color, width, dashed := strokeOf(k, kind, false)
					ui.Box(c).Size(20, 4).Draw(func(p *ui.Painter, r ui.Rect) {
						path := (&ui.Path{}).MoveTo(r.X+1, r.Y+2).LineTo(r.X+19, r.Y+2)
						if dashed {
							path = path.Dash(0, 5, 5)
						}
						p.StrokePath(path, width, color)
					})
					ui.Text(c, label).FontSize(12).TextColor(k.mutedText).SingleLine()
				})
			}
			legend("biological", tr("relation.biological"))
			legend("adopted", tr("relation.adopted")+" · "+tr("relation.step"))
			ui.Row(c).AlignItems(ui.Center).Gap(6).Children(func() {
				ui.Box(c).Size(12, 12).Draw(func(p *ui.Painter, r ui.Rect) {
					scale := float32(12) / 24
					p.Transform(ui.Scaling(scale, scale).Then(ui.Translation(r.X, r.Y)), 0, 0, func() {
						p.FillPath(heartPath, k.mutedText)
					})
				})
				ui.Text(c, tr("person.partners")).FontSize(12).TextColor(k.mutedText).SingleLine()
			})
		})
		ui.Column(c).Radius(8).Background(k.card).Shadow(0, 1, 2, 0, ui.RGBA(0, 0, 0, 0.05)).Clip().Children(func() {
			zoomButton := func(label string, icon *ui.SVG, fn func()) {
				button(c, label, variantOutline, sizeIcon, icon).Radius(0).OnClick(fn)
			}
			zoomButton(tr("tree.zoomOut"), iconMinus, func() { a.zoomAt(size.W/2, size.H/2, 1/1.25) })
			zoomButton(tr("tree.zoomIn"), iconPlus, func() { a.zoomAt(size.W/2, size.H/2, 1.25) })
			zoomButton(tr("tree.fit"), iconMaximize, func() { a.fit(size) })
		})
	})
}

// viewMenu is the web's View button over the canvas: the side of the family
// and what the cards show.
func (a *app) viewMenu(c *ui.Context, v *treeView) {
	k := tk(c)
	s := &a.tree
	ui.Row(c).Absolute().Left(12).Top(12).Children(func() {
		trigger := button(c, tr("tree.view"), variantOutline, sizeSm, iconSliders).Background(k.background).
			Shadow(0, 1, 2, 0, ui.RGBA(0, 0, 0, 0.05))
		trigger.OnClick(func() { s.viewOpen = !s.viewOpen })
		ui.Popover(c, trigger, &s.viewOpen, func() {
			ui.Column(c).Width(288).Gap(16).Padding(4).Children(func() {
				if len(v.Branches) > 1 {
					ui.Column(c).Gap(8).Children(func() {
						ui.Text(c, tr("tree.branch")).FontSize(14).FontWeight(500).TextColor(k.foreground)
						for _, b := range v.Branches {
							b := b
							row := ui.ButtonBase(c.Key("branch-"+b.ID)).Row().AlignItems(ui.Start).Gap(10).Padding(6, 8).Radius(8).
								Cursor(ui.CursorPointer).Label(localized(b.Label)).OnClick(func() {
								s.branch = b.ID
								a.loadTree()
							})
							if row.Hovered() {
								row.Background(k.muted)
							}
							row.Children(func() {
								chosen := b.ID == v.Branch
								ui.Box(c).Size(16, 16).MarginTop(2).Radius(8).Border(1, k.input).Center().Children(func() {
									if chosen {
										ui.Box(c).Size(8, 8).Radius(4).Background(k.primary)
									}
								})
								ui.Column(c).Grow(1).Gap(2).Children(func() {
									ui.Text(c, localized(b.Label)).FontSize(14).TextColor(k.foreground)
									ui.Text(c, localized(b.Hint)).FontSize(12).TextColor(k.mutedText)
								})
							})
						}
					})
				}
				ui.Column(c).Gap(10).Children(func() {
					ui.Text(c, tr("tree.show")).FontSize(14).FontWeight(500).TextColor(k.foreground)
					toggle := func(key, label string, on *bool, invert bool, changed func()) {
						value := *on
						if invert {
							value = !value
						}
						ui.Row(c).AlignItems(ui.Center).Justify(ui.SpaceBetween).Children(func() {
							ui.Text(c, label).FontSize(14).TextColor(k.foreground)
							ui.Switch(c.Key(key), &value).Label(label).OnClick(func() {
								if invert {
									*on = !value
								} else {
									*on = value
								}
								if changed != nil {
									changed()
								}
							})
						})
					}
					toggle("former", tr("tree.formerPartners"), &s.former, false, a.loadTree)
					toggle("kin", tr("tree.kinLabels"), &s.hideKin, true, nil)
					toggle("years", tr("tree.years"), &s.hideYears, true, nil)
				})
			})
		})
	})
}
