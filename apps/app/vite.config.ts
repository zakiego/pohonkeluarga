import { resolve } from "node:path"
import { defineConfig } from "vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { nitro } from "nitro/vite"

// scripts/build.sh sets SITE_DIR to the site's static export, so the server
// also serves the landing page and docs at / and /docs.
const siteDir = process.env.SITE_DIR
// TARGET=cloudflare builds a Cloudflare Worker instead of the Node server.
// See the Cloudflare page in the docs.
const workers = process.env.TARGET === "cloudflare"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  define: { "import.meta.env.WORKERS": JSON.stringify(workers) },
  // The Workers runtime provides cloudflare:* modules itself.
  build: workers ? { rolldownOptions: { external: [/^cloudflare:/] } } : undefined,
  plugins: [
    nitro({
      preset: workers ? "cloudflare-module" : undefined,
      // Named exports of this file become exports of the Worker, so Cloudflare
      // can find the PasswordHasher Durable Object class.
      serverEntry: workers ? "./src/server/password-hasher.ts" : undefined,
      publicAssets: siteDir ? [{ dir: resolve(siteDir), baseURL: "/", maxAge: 3600 }] : [],
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})
