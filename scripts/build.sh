#!/usr/bin/env bash
# Builds the site's static export and the app into one server: the landing
# page and docs become static files the app serves at / and /docs, next to
# its own routes (/app, /api, /login).
#
#   bash scripts/build.sh      then: node apps/app/.output/server/index.mjs
#
# TARGET=cloudflare builds a Cloudflare Worker instead. Then run
# `wrangler deploy` in apps/app. See apps/site/content/docs/cloudflare.mdx.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"

(cd "$root/apps/site" && pnpm exec next build)
(cd "$root/apps/app" && SITE_DIR="$root/apps/site/out" pnpm exec vite build)
