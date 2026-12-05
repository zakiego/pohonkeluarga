# Pohon Keluarga

A self-hosted family tree that a family keeps together. One person usually starts it, and relatives join to look things up or fill in what they know.

Every claim on the site and in the docs comes from this file, the code or the docs. No invented users, quotes or numbers.

## Users

- The family historian: one or two people per family who start the tree, add most people and invite the others. Comfortable on a laptop, patient with dates.
- Relatives: parents, aunts, cousins and grandparents who open an invite link from WhatsApp, mostly on a phone. They read more than they write, and they look for "how am I related to her?".
- Agents: Claude or another MCP client acting for one of the above, with that person's role.

## Surfaces

- The app at `/app`: trees, the tree canvas, a person's details, members and invites, settings with MCP tokens.
- The MCP server at `/api/mcp`.
- The site at `/` and `/docs`: the landing page and the docs.

## Product truth

- People, parent and child links (biological, adopted, step) and partnerships with start and end dates. Siblings are derived from shared parents.
- Partial dates: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`.
- Kinship labels in Indonesian and English, computed from the shortest path to the person in the center (`apps/app/src/lib/kinship.ts`).
- Private trees, three roles, one-time invite links tied to an email. The app sends no email.
- Indonesian is the default language, English the other one.
- Not yet: photos, GEDCOM import and export, password reset by email.

## Visual authority

`docs/style/ui.md` for the site, `docs/site-contract.md` and `docs/ui-contract.md` for what's specific here, and `DESIGN.md` for decisions.
