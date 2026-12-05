# Pohon Keluarga site: design contract

What's specific to this product's landing page and docs. The shared frame is in `docs/style/ui.md`.

## Audience and task

A family historian, or someone who self-hosts tools for their family, deciding in a minute whether this is the tree app for them, then finding how to run it.

## Category default and its opposite

The default genealogy page is beige paper, a green leafy tree illustration, smiling stock families and a sign-up form. Its predictable opposite is a bare developer README. This page instead shows the product's own idea on first load: a small family on the app's canvas whose labels change as the center moves (Ayah becomes Paman).

## Landing page shape

- Hero: the Experimental tag, "A family tree your whole family keeps together", one line about kinship labels, Read the docs and Open the app, then the family stage.
- One middle section, "One tree for the whole family", with three cards: the canvas, sharing, agents. Each links to its docs page.
- Closing: "Start your family tree", Read the docs and Host it yourself.

## Content rules

- Names in demos are made up (`apps/app/src/lib/demo-family.ts` and the stage's own list).
- Indonesian appears only where it's the product: kinship words and app labels quoted in the docs.

## Look

- The shared dark frame. The stage uses the app's green for lines and the center ring, and the app's avatar hues.
- The closing ornament is the family's lines drawn huge, not rings.

## Docs

- The docs use the app's face (Inter) and neutrals.
- Pages: Overview, Quickstart, The tree, Kinship names, Sharing, MCP, Self-hosting, Configuration, Changelog.

## States and sizes

- The stage has a wide layout (9 people) and a narrow one under 640px (6 people) so text stays readable on a phone.

## Motion

- The stage's lines draw in once on load. Every 3.2 seconds the center moves and the labels fade in. It holds when offscreen, in a hidden tab, or with reduced motion.
