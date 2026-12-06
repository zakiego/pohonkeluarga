package main

import (
	"context"
	"strings"

	"github.com/egoist/mygo/ui"
)

type formMode int

const (
	formNew formMode = iota + 1
	formEdit
	formRelative
)

// personForm is the web's PersonForm, for a new person, a relative or an edit.
type personForm struct {
	open       bool
	mode       formMode
	relType    string // parent, child or partner, for formRelative
	relTo      string
	personID   string
	name       string
	nicknames  string
	gender     int // 0 unknown, 1 male, 2 female
	birthDate  string
	birthPlace string
	deceased   bool
	deathDate  string
	deathPlace string
	notes      string
	saving     bool
	err        string
}

var genders = []string{"unknown", "male", "female"}

func (a *app) openForm(mode formMode, relType, relTo string) {
	f := personForm{open: true, mode: mode, relType: relType, relTo: relTo}
	if mode == formEdit && a.tree.detail != nil {
		p := a.tree.detail.Person
		f.personID, f.name = p.ID, p.Name
		f.nicknames = strings.Join(p.Nicknames, ", ")
		for i, g := range genders {
			if g == p.Gender {
				f.gender = i
			}
		}
		f.birthDate, f.birthPlace = str(p.BirthDate), str(p.BirthPlace)
		f.deceased, f.deathDate, f.deathPlace = p.Deceased, str(p.DeathDate), str(p.DeathPlace)
		f.notes = str(p.Notes)
	}
	a.tree.form = f
}

func (f *personForm) fields() map[string]any {
	nicknames := []string{}
	for _, n := range strings.Split(f.nicknames, ",") {
		if n = strings.TrimSpace(n); n != "" {
			nicknames = append(nicknames, n)
		}
	}
	opt := func(s string) any {
		if s = strings.TrimSpace(s); s != "" {
			return s
		}
		return nil
	}
	m := map[string]any{
		"name":        strings.TrimSpace(f.name),
		"nicknames":   nicknames,
		"gender":      genders[f.gender],
		"birth_place": opt(f.birthPlace),
		"deceased":    f.deceased,
		"death_place": opt(f.deathPlace),
		"notes":       opt(f.notes),
	}
	if d := strings.TrimSpace(f.birthDate); d != "" {
		m["birth_date"] = d
	}
	if d := strings.TrimSpace(f.deathDate); d != "" && f.deceased {
		m["death_date"] = d
	}
	return m
}

func (a *app) saveForm() {
	f := &a.tree.form
	if f.saving {
		return
	}
	f.saving, f.err = true, ""
	api, treeID := a.api, a.tree.id
	args := f.fields()
	args["tree_id"] = treeID
	tool := "add_person"
	switch f.mode {
	case formEdit:
		tool = "update_person"
		args["person_id"] = f.personID
	case formRelative:
		args["relation"] = map[string]any{"type": f.relType, "person_id": f.relTo}
	}
	mode, relTo := f.mode, f.relTo
	work(a, func(ctx context.Context) (string, error) {
		var out struct {
			ID string `json:"id"`
		}
		err := api.call(ctx, tool, args, &out)
		return out.ID, err
	}, func(id string, err error) {
		f.saving = false
		if err != nil {
			f.err = errorText(err)
			return
		}
		f.open = false
		switch mode {
		case formNew:
			if a.tree.focus == "" {
				a.tree.focus = id
			}
			a.tree.selected = id
		case formRelative:
			a.tree.selected = relTo
		}
		a.loadTree()
	})
}

func (a *app) formDialog(c *ui.Context) {
	k := tk(c)
	f := &a.tree.form
	title := tr("person.add")
	switch f.mode {
	case formEdit:
		title = tr("person.editTitle")
	case formRelative:
		title = tr("person.add" + strings.ToUpper(f.relType[:1]) + f.relType[1:])
	case formNew:
		if a.tree.view != nil && a.tree.view.People == 0 {
			title = tr("person.addFirst")
		}
	}
	dialog(c, &f.open, func() {
		ui.Text(c, title).FontSize(16).FontWeight(500).TextColor(k.foreground)
		ui.Scroll(c).MaxHeight(520).Children(func() {
			ui.Column(c).Gap(16).Padding(2).Children(func() {
				if f.err != "" {
					alertError(c, f.err)
				}
				textField(c, tr("person.name"), &f.name, tr("person.nameHint")).AutoFocus()
				textField(c, tr("person.nicknames"), &f.nicknames, "")
				ui.Column(c).Gap(8).Children(func() {
					ui.Text(c, tr("person.gender")).FontSize(14).FontWeight(500).TextColor(k.foreground)
					ui.Segmented(c.Key("gender"), &f.gender, tr("common.unknown"), tr("person.male"), tr("person.female"))
				})
				ui.Row(c).Gap(12).Children(func() {
					textField(c, tr("person.birthDate"), &f.birthDate, "1950-08-17").Width(160)
					ui.Column(c).Grow(1).Children(func() { textField(c, tr("person.birthPlace"), &f.birthPlace, "") })
				})
				ui.Row(c).AlignItems(ui.Center).Gap(8).Children(func() {
					ui.Switch(c.Key("deceased"), &f.deceased).Label(tr("person.deceased"))
					ui.Text(c, tr("person.deceased")).FontSize(14).TextColor(k.foreground)
				})
				if f.deceased {
					ui.Row(c).Gap(12).Children(func() {
						textField(c, tr("person.deathDate"), &f.deathDate, "").Width(160)
						ui.Column(c).Grow(1).Children(func() { textField(c, tr("person.deathPlace"), &f.deathPlace, "") })
					})
				}
				ui.Column(c).Gap(8).Children(func() {
					ui.Text(c, tr("person.notes")).FontSize(14).FontWeight(500).TextColor(k.foreground)
					ui.TextArea(c.Key("notes"), &f.notes).Height(72).Label(tr("person.notes"))
				})
			})
		})
		ui.Row(c).Justify(ui.End).Gap(8).Children(func() {
			button(c, tr("common.cancel"), variantOutline, sizeDefault, nil).OnClick(func() { f.open = false })
			b := button(c, tr("common.save"), variantDefault, sizeDefault, nil).OnClick(a.saveForm)
			if f.saving {
				b.Disabled(true)
			}
		})
	})
}

// personPanel is the web's PersonSheet, beside the canvas.
func (a *app) personPanel(c *ui.Context) {
	k := tk(c)
	s := &a.tree
	cd := a.cardByID(s.selected)
	ui.Column(c).Width(360).Background(k.background).BorderWidth(0, 0, 0, 1).BorderColor(k.border).Children(func() {
		ui.Row(c).AlignItems(ui.Center).Gap(12).Padding(16).Children(func() {
			name, initials, hue, deceased := "", "?", float32(220), false
			if cd != nil {
				name, initials, hue, deceased = cd.label(), cd.Initials, cd.Hue, cd.Deceased
			} else if s.detail != nil {
				name = relative{Name: s.detail.Person.Name, Nicknames: s.detail.Person.Nicknames}.label()
			}
			avatar(c, initials, hue, deceased, 40)
			ui.Column(c).Grow(1).Shrink(1).MinWidth(0).Gap(2).Children(func() {
				ui.Text(c, name).FontSize(16).FontWeight(600).TextColor(k.foreground).MaxLines(2)
				var sub []string
				if cd != nil {
					if r := cd.Relation.text(); r != "" {
						sub = append(sub, r)
					}
					if cd.Lifespan != "" {
						sub = append(sub, cd.Lifespan)
					}
				}
				if len(sub) > 0 {
					ui.Text(c, strings.Join(sub, " · ")).FontSize(14).TextColor(k.mutedText)
				}
			})
			// The web's More menu. Copy ID is for agents: every MCP tool that
			// works on one person takes it as person_id.
			id := s.selected
			button(c.Key("more"), tr("common.more"), variantGhost, sizeIcon, iconEllipsis).PopoverMenuButton(func(m *ui.Menu) {
				if m.Item(tr("person.copyId")).Chosen() {
					c.WriteClipboardThen(id, func(err error) {
						if err != nil {
							c.Toast(tr("errors.generic"))
						} else {
							c.Toast(tr("person.idCopied"))
						}
					})
				}
			}, ui.PopoverMenuButtonOptions{At: ui.AnchorBottomEnd, Self: ui.AnchorTopEnd})
			button(c, tr("common.close"), variantGhost, sizeIcon, iconX).OnClick(func() {
				s.selected, s.detail = "", nil
			})
		})
		ui.Row(c).Gap(8).PaddingX(16).Wrap().Children(func() {
			if s.selected != s.focus {
				button(c, tr("tree.focus"), variantOutline, sizeSm, iconCrosshair).OnClick(func() {
					// As the web (#24): a side picked for the last person isn't
					// this person's choice, so open their own family first.
					s.focus, s.branch = s.selected, ""
					a.loadTree()
				})
			}
			if a.canEdit() && s.detail != nil {
				button(c, tr("common.edit"), variantOutline, sizeSm, iconPencil).OnClick(func() { a.openForm(formEdit, "", "") })
			}
		})
		ui.Scroll(c).Grow(1).Children(func() {
			ui.Column(c).Gap(20).Padding(16).Children(func() {
				switch {
				case s.detailErr != "":
					alertError(c, s.detailErr)
				case s.detail == nil:
					ui.Row(c).Justify(ui.Center).Padding(24).Children(func() { ui.Spinner(c) })
				default:
					a.personFacts(c, s.detail)
					a.relativesSection(c, tr("person.parents"), s.detail.Parents, "parent")
					a.relativesSection(c, tr("person.partners"), s.detail.Partners, "partner")
					a.relativesSection(c, tr("person.children"), s.detail.Children, "child")
					if len(s.detail.Siblings) > 0 {
						a.relativesSection(c, tr("person.siblings"), s.detail.Siblings, "")
					}
				}
			})
		})
	})
}

func (a *app) personFacts(c *ui.Context, d *personDetail) {
	k := tk(c)
	p := d.Person
	fact := func(label, value string) {
		if strings.TrimSpace(value) == "" {
			return
		}
		ui.Column(c).Gap(2).Children(func() {
			ui.Text(c, label).FontSize(12).FontWeight(500).TextColor(k.mutedText)
			ui.Text(c, value).FontSize(14).TextColor(k.foreground).Selectable()
		})
	}
	ui.Column(c).Gap(12).Children(func() {
		nick := p.Nicknames
		if strings.TrimSpace(p.Name) == "" && len(nick) > 0 {
			nick = nick[1:]
		}
		fact(tr("person.nicknames"), strings.Join(nick, ", "))
		fact(tr("person.birth"), strings.Trim(str(p.BirthDate)+" · "+str(p.BirthPlace), " ·"))
		if p.Deceased {
			fact(tr("person.death"), strings.Trim(str(p.DeathDate)+" · "+str(p.DeathPlace), " ·"))
		}
		fact(tr("person.notes"), str(p.Notes))
	})
}

func (a *app) relativesSection(c *ui.Context, title string, list []relative, add string) {
	k := tk(c)
	s := &a.tree
	ui.Column(c).Gap(8).Children(func() {
		ui.Row(c).AlignItems(ui.Center).Justify(ui.SpaceBetween).Children(func() {
			ui.Text(c, title).FontSize(12).FontWeight(500).TextColor(k.mutedText)
			if add != "" && a.canEdit() {
				label := tr("person.add" + strings.ToUpper(add[:1]) + add[1:])
				button(c, label, variantGhost, sizeIcon, iconPlus).Size(24, 24).OnClick(func() {
					a.openForm(formRelative, add, s.selected)
				})
			}
		})
		if len(list) == 0 {
			ui.Text(c, "–").FontSize(14).TextColor(k.mutedText)
			return
		}
		for _, r := range list {
			r := r
			cd := a.cardByID(r.ID)
			row := ui.ButtonBase(c.Key("rel-"+title+r.ID)).Row().AlignItems(ui.Center).Gap(10).Padding(6, 8).Radius(8).
				Cursor(ui.CursorPointer).Label(r.label()).OnClick(func() { a.loadPerson(r.ID) })
			if row.Hovered() {
				row.Background(k.muted)
			}
			row.Children(func() {
				initials, hue, deceased := "?", float32(220), false
				if cd != nil {
					initials, hue, deceased = cd.Initials, cd.Hue, cd.Deceased
				} else if l := r.label(); l != "" {
					initials = strings.ToUpper(string([]rune(l)[:1]))
				}
				avatar(c, initials, hue, deceased, 28)
				ui.Column(c).Grow(1).Shrink(1).MinWidth(0).Children(func() {
					ui.Text(c, r.label()).FontSize(14).FontWeight(500).TextColor(k.foreground).SingleLine()
					if rel := r.Relation.text(); rel != "" {
						ui.Text(c, rel).FontSize(12).TextColor(k.mutedText).SingleLine()
					}
				})
			})
		}
	})
}
