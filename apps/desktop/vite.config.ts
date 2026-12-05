import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The sign-in screen is built from the web app's own components, styles and
// messages (apps/app/src, as "@"), so it looks the same as the web app.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("../app/src", import.meta.url)) },
    dedupe: ["react", "react-dom"],
  },
  server: {
    // The app loads this address during `mygo dev` (devUrl in mygo.config.ts).
    port: 5174,
    strictPort: true,
    watch: { ignored: ["**/.mygo/**", "**/build/**"] },
  },
})
