# Pohon Keluarga app: design contract

## Audience and task

Relatives on a phone who open an invite and want to find someone and see how they're related, and a family historian on a laptop adding people quickly.

## Category default and its opposite

The default family tree app is a heavy canvas of photo circles on a paper texture with a toolbar of tools. The opposite is a table of names. This app keeps a canvas but makes it light: hairline cards, smooth lines, and a label on every card that says what to call that person from the center.

## Shell

- A 56px top bar with the mark and the account menu (settings, language, sign out).
- The tree page adds a 48px bar with the tree name, people count, Members, and Add person for editors.
- The canvas fills the rest. The legend sits bottom left, zoom controls bottom right.
- A person's details open in a sheet: from the right on desktop, from the bottom on a phone.

## Rules (counted at the finish gate)

- One accent hue (green). Status colors only for errors.
- Radius scale: 6, 8, 12 (cards on the canvas), 9999 for avatars.
- shadcn components for every control. The canvas cards and lines are the one custom piece, because no component draws a family layout.
- Body text 14px, titles 18px, card names 13px.
- Every string lives in `id.ts` and `en.ts`.

## States per page

- Trees: empty (start a tree), list.
- Tree: empty (add the first person, or a note for viewers), canvas, details sheet, add or link a relative, edit, delete with a confirmation.
- Members: members, pending invites, the one-time link after inviting, owner settings, leave.
- Settings: no tokens, a fresh token shown once, the list.
- Invite: open, wrong email, already a member, used or revoked.

## Limitations

- No photos yet. Avatars are initials on a per-person hue.
- The canvas shows one branch: the eldest ancestor of the center person and their descendants. In-laws' own parents appear when one of them is the center.
