import { createFileRoute, redirect } from "@tanstack/react-router"

// In production the landing page's static index.html answers "/" first. This
// route only runs in development, where there is no landing page.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/app" })
  },
})
