# AGENTS.md

Pohon Keluarga: a self-hosted family tree that a family keeps together. `PRODUCT.md` has who it's for and what it does, `README.md` has setup and deploy. Read the section you're working on before writing code.

## Layout

```
apps/app     the product: TanStack Start (React, server functions), Drizzle on libSQL,
             Better Auth email and password, shadcn on ui-sdk. Served under /app
apps/site    the landing page and the docs (Next.js static export with Fumadocs),
             copied into the app's public assets at build time so one server serves both
apps/desktop the desktop app: native UI in Go (MyGo), styled after the web app. It signs in
             with the device flow (apps/app/src/server/desktop-auth.ts) and reads and writes
             through the MCP tools; get_tree_view gives it the web canvas's own layout
docs/        design contracts and the style docs
scripts/     the combined build (build.sh), worktree setup and cleanup, the style check, the release script
```

## Rules

### Two builds, SQLite in both

The default build is the Node server in the Docker image. It talks to SQLite through `@libsql/client` and `drizzle-orm/libsql` (`src/server/db/node.ts`). `DATABASE_URL` is a local file in development (`file:./data/pohonkeluarga.db`) and a file or libSQL URL in production.

`TARGET=cloudflare bash scripts/build.sh` builds a Cloudflare Worker (`apps/site/content/docs/cloudflare.mdx`). It uses a D1 database bound as `DB`, or else a libSQL server at `DATABASE_URL` (`src/server/db/workers.ts`). The maintainer's own instance runs this build (see Production). Docker stays the default for self-hosters, so both builds have to keep working.

Every query goes through the shared `Db` type from `src/server/db/client.ts`, so both drivers run the same code. Write with `runBatch`, never an interactive transaction, because D1 has none. Don't add a third driver.

### Migrations run on start

`apps/app/src/server/db/client.ts` applies the migrations in `apps/app/drizzle` the first time the database is used. The Node build reads the folder from disk. The Worker build bundles it (`src/server/db/migrations.ts`) with the same bookkeeping, and `migrations.test.ts` checks the two agree. Migrations are generated, never hand-written:

```bash
cd apps/app
pnpm db:generate   # after changing src/server/db/schema.ts
```

Never rename or edit a migration that has shipped. Add a new one.

### Every server function checks access

Tree data is private. A server function that reads or writes a tree calls `requireTreeRole(treeId, role)` from `apps/app/src/server/access.ts` first. Nothing reads a tree by id without it.

### One set of rules for the app and agents

`apps/app/src/server/people.ts` holds the rules for reading and changing people and links. The server functions (`src/functions/`) and the MCP tools (`src/server/mcp.ts`) both call it after an access check, so a rule changes in one place. A new or changed MCP tool also updates `apps/site/content/docs/mcp.mdx`.

### Copy lives in the message files

Every string a person reads in the app lives in `apps/app/src/i18n/messages/id.ts` and `en.ts`, with the same keys. `id` is the default locale. `messages.test.ts` fails when the two disagree. The desktop app embeds them as `apps/desktop/messages.json`: run `node scripts/messages.ts` in `apps/desktop` after changing them.

## Commands

CI (`.github/workflows/ci.yml`) runs these on every push and pull request. Run them before you push:

```bash
cd apps/app && pnpm exec tsc --noEmit      # app typecheck
cd apps/app && pnpm exec vitest run        # app tests
cd apps/desktop && node scripts/messages.ts --check && go vet ./... && go test ./...   # desktop app
bash scripts/build.sh                      # site build, then the app with the site inside
bash scripts/check-style.sh                # writing rules, from the root
node scripts/release.ts check              # changelog and version agree
node scripts/release.ts suggest            # the bump Unreleased calls for
```

## Versions and changelog

The desktop app versions on its own: `apps/desktop/mygo.json`, `apps/desktop/CHANGELOG.md`, tags `desktop-vX.Y.Z` and `.github/workflows/release-desktop.yml`. The rest of this section is the web app's.

- SemVer. The version lives only in the root `package.json` `"version"`. It is `0.0.0` until the first release, which is `0.1.0`.
- The changelog is `apps/site/content/docs/changelog.mdx` (https://pohonkeluarga.zakiego.com/docs/changelog). Every user-visible PR adds one short line under `## Unreleased` in the same PR, ending with its PR link once the PR is open. `node scripts/release.ts check` fails when the changelog and the version disagree.
- A release is a PR from `release/vX.Y.Z`, opened with `node scripts/release.ts open <bump>`. Merging it is the maintainer's yes, and `node scripts/release.ts tag-merged` tags it after. Other PRs never bump the version. Never bump it by hand.
- `docs/style/git.md` has the full rules.

## Style

- `docs/style/writing.md`: every piece of text. `bash scripts/check-style.sh` checks it.
- `docs/style/code.md`: every code change.
- `docs/style/ui.md`: the public site's shared look.
- `docs/style/git.md`: branches, commits, pull requests, changelog entries and releases.
- `PRODUCT.md`, `DESIGN.md`, `docs/site-contract.md`, `docs/ui-contract.md`: what is specific to this product.

In this repo:

- App copy is Indonesian by default with an English translation. Indonesian is allowed in `apps/app/src/i18n/messages/id.ts` and in the landing and docs only where they quote the app. Everything else is English.
- The landing page is bright and has its own look (`apps/site/components/landing/home.css`), not the shared dark landing frame in `docs/style/ui.md`. The maintainer's call on 2026-12-05. The docs and the footer credit still follow the shared rules.
- The app's UI is built from shadcn components on the ui-sdk base (`apps/app/components.json`). Add a missing one with the shadcn CLI before writing custom markup.

## Skills

Repo workflows live in `.agents/skills/` (`.claude/skills` links there). Use them instead of improvising:

- `pohonkeluarga-changelog`: add an Unreleased entry for a user-visible change.
- `pohonkeluarga-release`: tag the merged release, open the next release PR.
- `pohonkeluarga-pr`: checks and conventions before opening a PR against `main`.

## Worktrees

```bash
bash scripts/setup-worktree.sh   # copy local env files from the main checkout, install
bash scripts/clean-worktree.sh   # delete node_modules and build output (linked worktrees only)
```

The T3 actions in `t3.json` need importing in Settings > Projects > Actions.

## Production

Production is the maintainer's instance at pohonkeluarga.zakiego.com: the Cloudflare Worker `pohonkeluarga` with the D1 database `pohonkeluarga`, on the maintainer's Cloudflare account. Its settings are `apps/app/wrangler.production.jsonc`, and `AUTH_SECRET` is a Worker secret.

Workers Builds deploys every push to `main`: it copies that file to `apps/app/wrangler.jsonc`, runs `TARGET=cloudflare bash scripts/build.sh`, then `wrangler deploy` in `apps/app`. A pull request that breaks the Worker build breaks production, so check `TARGET=cloudflare bash scripts/build.sh` before merging changes to the server, the build or the wrangler settings.

Don't deploy or write to the production database from a dev session.
