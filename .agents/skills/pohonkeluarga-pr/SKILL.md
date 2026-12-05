---
name: pohonkeluarga-pr
description: Open a pull request in zakiego/pohonkeluarga the repo's way. Branches from origin/main, runs the checks for the packages touched, makes sure the changelog has the change, and opens a draft PR against main with a TL;DR-first body. Use when asked to "open a PR", "create a PR", "ship this", or "/pd" in the pohonkeluarga repo. Overrides the generic github-create-pr skill here.
---

# Pohon Keluarga PR

## Before pushing

1. The branch is based on `origin/main`, and the PR targets `main`.
2. Commits are Conventional Commits, one logical change each, tests passing at every commit (`docs/style/git.md`). Scopes in use: `app`, `db`, `auth`, `i18n`, `site`, `docker`, `ci`. Breaking changes get `!`.
3. Run the checks for every package the diff touches (find them with `git diff --name-only origin/main...`):
   ```bash
   cd apps/app && pnpm exec tsc --noEmit      # app typecheck
   cd apps/app && pnpm exec vitest run        # app tests
   cd apps/app && pnpm exec vite build        # app build
   cd apps/site && pnpm exec next build       # site build
   bash scripts/check-style.sh
   ```
4. Changelog: if the change is user-visible, `## Unreleased` in `apps/site/content/docs/changelog.mdx` has its line (`pohonkeluarga-changelog`), one short sentence. `node scripts/release.ts check` passes. Don't bump the version in the PR: that happens in the release PR (`pohonkeluarga-release`).
5. Schema changed? A new migration from `pnpm db:generate` is in the diff (`AGENTS.md`, Rules).
6. New app copy? Both `id.ts` and `en.ts` have it.
- Visible change? You have before and after screenshots.
- No em dashes in code, comments, docs or the PR. English everywhere.

## Open it

- Draft, assigned to `zakiego`, labels picked from `gh label list`.
- Body through `--body-file`, never inline. No session links.
- Title is the main commit's subject, Conventional Commits style.

```bash
gh pr create --draft --base main --assignee zakiego --label <label> --title "<type(scope): subject>" --body-file /tmp/pohonkeluarga-pr.md
```

Body shape (one line per paragraph, GitHub reflows them):

```md
TL;DR: <one or two sentences on what changes for someone running Pohon Keluarga>

## What changed
- <one line per logical change>

## How I checked
- <commands run and their result>
- <screenshots for visible changes>

## Changelog
<the Unreleased lines this PR adds, or "None: internal only">
```

Right after `gh pr create`, end the changelog line with the new PR's link (`([#N](https://github.com/zakiego/pohonkeluarga/pull/N))`), commit it as `docs(changelog): link the PR` and push.

When the user asked for the PR, push and create it without showing a draft first, then send the link. Otherwise show the title and body and wait.
