import handler, { createServerEntry } from "@tanstack/react-start/server-entry"
import { withFallback } from "@/server/fallback-page"

// The server entry for both builds (Node and the Cloudflare Worker). Errors
// that escape the app, like a crash before the page renders, are logged and
// answered with the static 503 page instead of a raw error.
export default createServerEntry({
  fetch: (request, opts) => withFallback(request, () => handler.fetch(request, opts)),
})
