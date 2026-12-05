# Pohon Keluarga

A self-hosted family tree your whole family keeps together. Add people, link parents, partners and children, and see everyone on one canvas where each card says what to call that relative, from Kakek to Sepupu. Share a tree with roles, and let Claude or another agent help through an MCP server.

[Website](https://pohonkeluarga.zakiego.com) · [Docs](https://pohonkeluarga.zakiego.com/docs) · [Changelog](https://pohonkeluarga.zakiego.com/docs/changelog)

> [!NOTE]
> Pohon Keluarga is experimental and still early. Things may change between releases, so keep a backup of your database.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/site/public/docs/screenshots/tree-dark.webp">
  <img src="apps/site/public/docs/screenshots/tree-light.webp" alt="A family tree on the canvas: three generations joined by smooth green lines, each card with a kinship label" width="1280" height="820">
</picture>

"Pohon keluarga" means family tree in Indonesian. The app speaks Indonesian by default and English when you switch, and it names relatives the way an Indonesian family does: Ayah, Bibi, Mertua, Besan. It runs as one Docker container with SQLite, either a local file or a libSQL server.

## Features

- A canvas with generations top to bottom, partners side by side, and smooth lines from parents to children.
- Kinship labels on every card, seen from whoever is in the center.
- Partial dates: a year, a month or a full date.
- Private trees with viewer, editor and owner roles, and one-time invite links.
- An MCP server with personal tokens, so agents can look people up and add relatives.
- Email and password sign-in, with open or invite-only sign-up.
- A desktop app for macOS, Windows and Linux that signs in when you approve it in your browser ([docs](https://pohonkeluarga.zakiego.com/docs/desktop)).

## How it works

![One Node container serves the app, the MCP server and the site, and stores everything in SQLite over libSQL](docs/diagrams/architecture.svg)

The app is TanStack Start with Better Auth and Drizzle on libSQL. The landing page and docs are a Next.js static build that the same server hands out at `/` and `/docs`. Migrations run when the server starts.

## Quick start

```bash
git clone https://github.com/zakiego/pohonkeluarga
cd pohonkeluarga
printf 'PUBLIC_URL=http://localhost:4817\nAUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > .env
docker compose up -d --build
```

Open `http://localhost:4817/signup`, create an account, and start a tree. The [quickstart](https://pohonkeluarga.zakiego.com/docs/quickstart) walks through it.

## Configuration

| Variable | Default | What it does |
| --- | --- | --- |
| `PUBLIC_URL` | required | The address people open, for cookies and invite links |
| `AUTH_SECRET` | required | Signs sessions (`openssl rand -hex 32`) |
| `DATABASE_URL` | `file:./data/pohonkeluarga.db` | A libSQL URL or a local file |
| `DATABASE_AUTH_TOKEN` | | The token for a libSQL server |
| `SIGNUP` | `open` | `invite` allows only emails with a pending invite |

Any of them can be read from a file with a `_FILE` suffix, for Docker secrets. `env.example` has the same list. [Configuration](https://pohonkeluarga.zakiego.com/docs/configuration) has the details.

## Deployment

`compose.yaml` publishes the container on `127.0.0.1:4817` with a healthcheck on `/api/health` and a `data` volume. Put a reverse proxy or a tunnel in front for HTTPS. An upgrade is `git pull` and `docker compose up -d --build`. See [Self-hosting](https://pohonkeluarga.zakiego.com/docs/self-hosting).

## Development

You need Node 24 and pnpm (the version in `package.json`).

```bash
pnpm install
cd apps/app && pnpm dev          # the app on http://localhost:4920/app, with a local SQLite file
cd apps/site && pnpm dev         # the site on http://localhost:4921
cd apps/desktop && go tool mygo dev   # the desktop app (MyGo), which needs Go
```

Before a PR:

```bash
cd apps/app && pnpm exec tsc --noEmit && pnpm exec vitest run
bash scripts/build.sh
bash scripts/check-style.sh
node scripts/release.ts check
```

`node scripts/seed-demo.ts` in `apps/app` fills a tree with a made-up family through the MCP server (it needs `PK_TOKEN`, a token from Settings).

## Contributing

Bug reports and small fixes are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup and the conventions, and the [code of conduct](CODE_OF_CONDUCT.md) applies. Report a vulnerability privately, the way [SECURITY.md](SECURITY.md) describes.

## License

[MIT](LICENSE)
