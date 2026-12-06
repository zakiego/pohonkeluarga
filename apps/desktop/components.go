package main

import (
	"github.com/egoist/mygo/ui"
)

// The web app's shadcn components (apps/app/src/components/ui), drawn with
// the same sizes and tokens.

type variant int

const (
	variantDefault variant = iota // bg-primary
	variantOutline
	variantSecondary
	variantGhost
	variantDestructive
)

type size int

const (
	sizeDefault size = iota // h-8
	sizeSm                  // h-7
	sizeIcon                // size-8
)

// button is the web's Button: h-8, px-2.5, rounded-lg, text-sm font-medium.
func button(c *ui.Context, label string, v variant, s size, icon *ui.SVG) ui.Element {
	k := tk(c)
	b := ui.ButtonBase(c).Row().AlignItems(ui.Center).Justify(ui.Center).Gap(6).Radius(8).
		FontSize(14).FontWeight(500).Cursor(ui.CursorPointer).Label(label)
	switch s {
	case sizeSm:
		b.Height(28).PaddingX(10).FontSize(12.8).Gap(4).Radius(8)
	case sizeIcon:
		b.Size(32, 32)
	default:
		b.Height(32).PaddingX(10)
	}
	hover := b.Hovered()
	var fg ui.Color
	switch v {
	case variantDefault:
		bg := k.primary
		if hover {
			bg = k.primary.Alpha(0.8)
		}
		b.Background(bg)
		fg = k.primaryText
	case variantOutline:
		if c.Theme().Dark {
			bg := k.input.Alpha(0.3)
			if hover {
				bg = k.input.Alpha(0.5)
			}
			b.Background(bg).Border(1, k.input)
		} else {
			bg := k.background
			if hover {
				bg = k.muted
			}
			b.Background(bg).Border(1, k.border)
		}
		fg = k.foreground
	case variantSecondary:
		bg := k.secondary
		if hover {
			bg = k.secondary.Mix(k.foreground, 0.05)
		}
		b.Background(bg)
		fg = k.foreground
	case variantGhost:
		if hover {
			if c.Theme().Dark {
				b.Background(k.muted.Alpha(0.5))
			} else {
				b.Background(k.muted)
			}
		}
		fg = k.foreground
	case variantDestructive:
		b.Background(k.destructive.Alpha(0.1))
		if hover {
			b.Background(k.destructive.Alpha(0.2))
		}
		fg = k.destructive
	}
	b.TextColor(fg)
	b.Children(func() {
		if icon != nil {
			ui.Icon(c, icon).Size(16, 16).TextColor(fg)
		}
		if s != sizeIcon {
			ui.Text(c, label).TextColor(fg).SingleLine()
		}
	})
	if s == sizeIcon {
		b.Tooltip(label)
	}
	return b
}

// cardBox is the web's Card: rounded-xl, bg-card, ring-1 ring-foreground/10,
// with 16px spacing.
func cardBox(c *ui.Context) ui.Element {
	k := tk(c)
	return ui.Column(c).Radius(12).Background(k.card).Border(1, k.foreground.Alpha(0.1)).Clip()
}

// cardHeader is the title and the muted description under it.
func cardHeader(c *ui.Context, title, description string) {
	k := tk(c)
	ui.Column(c).Gap(4).Padding(16, 16, 0, 16).Children(func() {
		ui.Text(c, title).FontSize(16).FontWeight(500).TextColor(k.foreground)
		if description != "" {
			ui.Text(c, description).FontSize(14).TextColor(k.mutedText)
		}
	})
}

// cardFooter is the web's CardFooter: border-t, bg-muted/50.
func cardFooter(c *ui.Context) ui.Element {
	k := tk(c)
	return ui.Row(c).AlignItems(ui.Center).Gap(8).Padding(16).Background(k.muted.Alpha(0.5)).
		BorderWidth(1, 0, 0, 0).BorderColor(k.border)
}

// textField is the web's Field with a FieldLabel over an Input (h-8,
// rounded-lg, border-input).
func textField(c *ui.Context, label string, value *string, placeholder string) ui.Element {
	k := tk(c)
	var input ui.Element
	ui.Column(c).Gap(8).Children(func() {
		ui.Text(c, label).FontSize(14).FontWeight(500).TextColor(k.foreground)
		input = ui.TextInputBase(c, value).Height(32).PaddingX(10).Radius(8).
			Border(1, k.input).FontSize(14).TextColor(k.foreground).Label(label)
		if placeholder != "" {
			input.Placeholder(placeholder).PlaceholderColor(k.mutedText)
		}
		if c.Theme().Dark {
			input.Background(k.input.Alpha(0.3))
		}
		if input.Focused() {
			input.Border(1, k.ring)
		}
	})
	return input
}

// alertError is the web's destructive Alert.
func alertError(c *ui.Context, message string) {
	k := tk(c)
	ui.Row(c).Padding(8, 10).Radius(8).Background(k.card).Border(1, k.border).Children(func() {
		ui.Text(c, message).FontSize(14).TextColor(k.destructive).Grow(1)
	})
}

// brandMark is the web's BrandMark: one person whose line splits into two.
var brandMarkSVG = ui.MustParseSVG([]byte(`<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M12 7.5C12 13 6 12 6 17.5M12 7.5C12 13 18 12 18 17.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
<circle cx="12" cy="5" r="3" fill="currentColor"/>
<circle cx="6" cy="19" r="2.5" fill="currentColor" fill-opacity="0.55"/>
<circle cx="18" cy="19" r="2.5" fill="currentColor" fill-opacity="0.55"/>
</svg>`))

func brandMark(c *ui.Context) {
	ui.Icon(c, brandMarkSVG).Size(24, 24).TextColor(tk(c).primary)
}

// Lucide icons the web app uses, at their 24px grid.
func lucide(paths string) *ui.SVG {
	return ui.MustParseSVG([]byte(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">` + paths + `</svg>`))
}

var (
	iconPlus         = lucide(`<path d="M5 12h14"/><path d="M12 5v14"/>`)
	iconMinus        = lucide(`<path d="M5 12h14"/>`)
	iconMaximize     = lucide(`<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>`)
	iconChevronRight = lucide(`<path d="m9 18 6-6-6-6"/>`)
	iconX            = lucide(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`)
	iconTrees        = lucide(`<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>`)
	iconUser         = lucide(`<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>`)
	iconLogOut       = lucide(`<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>`)
	iconPencil       = lucide(`<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>`)
	iconCrosshair    = lucide(`<circle cx="12" cy="12" r="10"/><path d="M22 12h-4"/><path d="M6 12H2"/><path d="M12 6V2"/><path d="M12 22v-4"/>`)
	iconEllipsis     = lucide(`<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>`)
	iconUsers        = lucide(`<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`)
	iconSliders      = lucide(`<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>`)
	iconRefresh      = lucide(`<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>`)
)

// heartPath is lucide's heart, for the partner knots on the canvas.
var heartPath = ui.MustParsePath("M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5")

// avatar is the web's PersonAvatar: initials on the person's tint, gray once
// they've passed away.
func avatar(c *ui.Context, initials string, hue float32, deceased bool, d float32) ui.Element {
	bg, fg := personTint(c, hue, deceased)
	a := ui.Box(c).Size(d, d).Radius(d / 2).Background(bg).Center()
	a.Children(func() {
		ui.Text(c, initials).FontSize(d * 0.375).FontWeight(600).TextColor(fg)
	})
	return a
}
