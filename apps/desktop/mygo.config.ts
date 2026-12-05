import { defineConfig } from "mygo-cli"

export default defineConfig({
  name: "Pohon Keluarga",
  identifier: "com.zakiego.pohonkeluarga",
  version: "0.1.0",
  copyright: "© 2026 Zakiego",
  // `mygo dev` runs devCommand and loads devUrl; `mygo build` runs
  // buildCommand and embeds frontendDist into the app.
  devUrl: "http://localhost:5174",
  devCommand: "pnpm run dev:web",
  buildCommand: "pnpm run build:web",
  frontendDist: "dist",
  bindings: "src/mygo.ts",
  out: "build",
  updates: {
    publicKey: "iSkrzJlhr8XK3G/9wMDbP1KDadALU+nrLxFyrdIfvDI=",
    github: "zakiego/pohonkeluarga",
    // The web app's releases are tagged vX.Y.Z; the desktop app's are desktop-vX.Y.Z.
    tagPrefix: "desktop-v",
  },
})
