# Pohon Keluarga design

The app follows the Cloudflare dashboard for app screens and Linear for the public site, through the maintainer's shared rules. What makes it this product:

- One green accent (`oklch(0.47 0.095 158)`, lighter in dark mode) for the primary action, focus, the center person's ring and the parent-to-child lines. Nothing else is green.
- An achromatic canvas with a dot grid, white cards with a hairline ring, 14px text, Inter.
- Each person gets one soft avatar hue from their id (`lib/person.ts`), the same everywhere they appear. Deceased people show in grayscale.
- Lines are smooth S-curves. Solid for biological, dashed for adopted and step. Partners join with a short gray line and a small heart.
- The mark is drawn, not taken from an icon set: one person at the top whose line splits into two curves to two children.
- Components are shadcn on the ui-sdk base (`apps/app/components.json`).

## Decisions

- 2026-12-05, landing page: bright, in the app's own colors, instead of the shared dark landing frame the other OSS sites use. The maintainer's words: "Make the landing page bright, and dont use our oss landing apge style". The hero shows the family canvas inside a white app window on the dotted canvas, with kinship words floating around it.

- 2026-12-05, tree view: three variants behind a picker. Kanvas (interaction model: a pan and zoom canvas of the whole branch), Fokus (layout: one person in the middle with parents, partners and children in bands), Silsilah (density: an indented list from the eldest ancestor with search). Kept: Kanvas. The maintainer's reason: "aku suka garis yang smooth seperti ini dan background yang tidak sepi" (smooth lines like T3's environment map, and a background that isn't empty), then "Use kanvas style". So the canvas got smooth curves, a visible dot grid, generation labels and a legend.
