package main

import (
	_ "embed"
	"log"

	"github.com/egoist/mygo/ui"
)

// The web app's look: the tokens of apps/app/src/styles.css, its Inter font
// and its sizes (14px text, 8px corners), so the desktop matches it.

//go:embed fonts/Inter.ttf
var interFont []byte

func init() {
	if err := ui.RegisterFont(interFont, "Inter"); err != nil {
		log.Printf("font: %v", err)
	}
}

type tokens struct {
	background, foreground, card, primary, primaryText ui.Color
	secondary, muted, mutedText, destructive           ui.Color
	border, input, ring                                ui.Color
}

var (
	lightTokens = tokens{
		background:  ui.Oklch(0.9875, 0, 0),
		foreground:  ui.Oklch(0.145, 0, 0),
		card:        ui.Oklch(1, 0, 0),
		primary:     ui.Oklch(0.47, 0.095, 158),
		primaryText: ui.Oklch(0.985, 0, 0),
		secondary:   ui.Oklch(0.97, 0, 0),
		muted:       ui.Oklch(0.97, 0, 0),
		mutedText:   ui.Oklch(0.556, 0, 0),
		destructive: ui.Oklch(0.577, 0.245, 27.325),
		border:      ui.Oklch(0.145, 0, 0).Alpha(0.10),
		input:       ui.Oklch(0.145, 0, 0).Alpha(0.14),
		ring:        ui.Oklch(0.47, 0.095, 158),
	}
	darkTokens = tokens{
		background:  ui.Oklch(0.13, 0, 0),
		foreground:  ui.Oklch(0.985, 0, 0),
		card:        ui.Oklch(0.175, 0, 0),
		primary:     ui.Oklch(0.76, 0.11, 158),
		primaryText: ui.Oklch(0.16, 0.02, 158),
		secondary:   ui.Oklch(0.269, 0, 0),
		muted:       ui.Oklch(0.269, 0, 0),
		mutedText:   ui.Oklch(0.708, 0, 0),
		destructive: ui.Oklch(0.704, 0.191, 22.216),
		border:      ui.Oklch(1, 0, 0).Alpha(0.10),
		input:       ui.Oklch(1, 0, 0).Alpha(0.15),
		ring:        ui.Oklch(0.76, 0.11, 158),
	}
)

// tk returns the tokens of the window's appearance.
func tk(c *ui.Context) tokens {
	if c.Theme().Dark {
		return darkTokens
	}
	return lightTokens
}

// applyTheme sets the window's theme from the tokens, following the system's
// light or dark appearance.
func applyTheme(c *ui.Context) {
	base := c.Theme()
	k := lightTokens
	if base.Dark {
		k = darkTokens
	}
	t := *base
	t.Background = k.background
	t.Surface = k.card
	t.SurfaceHover = k.muted
	t.SurfacePressed = k.muted
	t.Border = k.border
	t.Text = k.foreground
	t.TextMuted = k.mutedText
	t.Accent = k.primary
	t.AccentHover = k.primary.Alpha(0.8)
	t.AccentPressed = k.primary.Alpha(0.8)
	t.AccentText = k.primaryText
	t.InactiveAccent = k.primary
	t.Danger = k.destructive
	t.Focus = k.ring.Alpha(0.5)
	t.Font = "Inter"
	t.FontSize = 14
	t.Radius = 8
	c.SetTheme(&t)
}

// personTint is the avatar of a person: the web's .person-tint for a hue,
// in gray once they've passed away (the web's grayscale).
func personTint(c *ui.Context, hue float32, deceased bool) (bg, fg ui.Color) {
	chroma := float32(1)
	if deceased {
		chroma = 0
	}
	if c.Theme().Dark {
		return ui.Oklch(0.33, 0.05*chroma, hue), ui.Oklch(0.9, 0.05*chroma, hue)
	}
	return ui.Oklch(0.93, 0.045*chroma, hue), ui.Oklch(0.38, 0.08*chroma, hue)
}
