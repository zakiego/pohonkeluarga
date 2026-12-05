import { resolve } from "node:path"
import { defineConfig } from "vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { nitro } from "nitro/vite"

// scripts/build.sh sets SITE_DIR to the site's static export, so the server
// also serves the landing page and docs at / and /docs.
const siteDir = process.env.SITE_DIR

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    nitro({ publicAssets: siteDir ? [{ dir: resolve(siteDir), baseURL: "/", maxAge: 3600 }] : [] }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})
