# syntax=docker/dockerfile:1
# One image, one process: the TanStack Start server (apps/app) serves the app,
# the API, the MCP endpoint, and the site's static export (apps/site) at / and
# /docs. See scripts/build.sh for the same build outside Docker.
#
#   1. build  pnpm installs the workspace, Next exports the site, Vite and
#             Nitro build the server with the site's files as public assets
#   2. final  node alpine with only .output and the migrations, user node

# --- 1. build -----------------------------------------------------------------
# Node 24, the version CI tests. Node 25 dropped the bundled corepack, which
# runs the pnpm pinned in package.json's packageManager.
FROM node:24-alpine AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo
# Manifests first, so the install layer stays cached until dependencies change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/app/package.json apps/app/
COPY apps/site/package.json apps/site/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY apps ./apps
RUN cd apps/site && pnpm exec next build
RUN cd apps/app && SITE_DIR=/repo/apps/site/out pnpm exec vite build

# --- 2. final -----------------------------------------------------------------
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 MIGRATIONS_DIR=/app/drizzle
# The default database is a SQLite file here; compose mounts a volume on it.
RUN mkdir -p /app/data && chown node:node /app/data
USER node
# .output is self-contained, no node_modules needed.
COPY --from=build --chown=node:node /repo/apps/app/.output ./.output
COPY --from=build --chown=node:node /repo/apps/app/drizzle ./drizzle
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
