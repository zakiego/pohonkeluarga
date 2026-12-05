# Pohon Keluarga site: design contract

What's specific to this product's landing page and docs. The shared frame is in `docs/style/ui.md`.

## Audience and task

A family historian, or someone who self-hosts tools for their family, deciding in a minute whether this is the tree app for them, then finding how to run it.

## Category default and its opposite

The default genealogy page is beige paper, a green leafy tree illustration, smiling stock families and a sign-up form. Its predictable opposite is a bare developer README. This page instead shows the product's own idea on first load: a small family on the app's canvas whose labels change as the center moves (Ayah becomes Paman).

## Landing page shape

- Hero, centered: the Experimental tag, "A family tree your whole family keeps together", one line about kinship labels, Open the app and Read the docs, then the family stage in a white app window with kinship words floating around it.
- "One person with a different name from every seat": the same card (Hasan) seen from three relatives.
- "One tree for the whole family": three cards (the canvas, sharing, agents), each linking to its docs page.
- Closing in a light green band: "Start your family tree", Open the app and Host it yourself.

## Content rules

- Names in demos are made up (`apps/app/src/lib/demo-family.ts` and the stage's own list).
- Indonesian appears only where it's the product: kinship words and app labels quoted in the docs.

## Look

- Bright, not the shared dark frame (the maintainer's call, 2026-12-05): the app's soft gray canvas with a dot grid, white cards with hairline rings, the app's green as the one accent, and the app's avatar hues.
- Social cards use the same bright colors.

## Docs

- The docs use the app's face (Inter) and neutrals.
- Pages: Overview, Quickstart, The tree, Kinship names, Sharing, MCP, Self-hosting, Configuration, Changelog.

## States and sizes

- The stage has a wide layout (9 people) and a narrow one under 640px (6 people) so text stays readable on a phone.

## Motion

- The stage's lines draw in once on load. Every 3.2 seconds the center moves and the labels fade in. It holds when offscreen, in a hidden tab, or with reduced motion.
