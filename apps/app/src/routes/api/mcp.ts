import { createFileRoute } from "@tanstack/react-router"
import { userForToken } from "@/server/api-tokens"
import { userForSessionToken } from "@/server/desktop-auth"
import { handleMcpMessage } from "@/server/mcp"

function unauthorized() {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Send a token from Settings as Authorization: Bearer pk_..." } },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="pohonkeluarga"' } },
  )
}

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      // Stateless server: no event stream to open and no session to end.
      GET: () => new Response(null, { status: 405, headers: { Allow: "POST" } }),
      DELETE: () => new Response(null, { status: 405, headers: { Allow: "POST" } }),
      POST: async ({ request }) => {
        const header = request.headers.get("authorization") ?? ""
        const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : ""
        // A personal token from Settings, or the desktop app's session token.
        const user = token ? ((await userForToken(token)) ?? (await userForSessionToken(token))) : null
        if (!user) return unauthorized()
        let body: unknown
        try {
          body = await request.json()
        } catch {
          return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }, { status: 400 })
        }
        if (Array.isArray(body)) {
          const answers = (await Promise.all(body.map((m) => handleMcpMessage(user, m)))).filter(Boolean)
          return answers.length ? Response.json(answers) : new Response(null, { status: 202 })
        }
        const answer = await handleMcpMessage(user, body as Parameters<typeof handleMcpMessage>[1])
        return answer ? Response.json(answer) : new Response(null, { status: 202 })
      },
    },
  },
})
