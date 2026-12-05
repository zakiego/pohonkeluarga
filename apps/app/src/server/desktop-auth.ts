import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthEndpoint } from "better-auth/api"
import { deviceAuthorization } from "better-auth/plugins/device-authorization"
import { and, eq, gt } from "drizzle-orm"
import type { SessionUser } from "./auth"
import { getDb } from "./db/client"
import { session, user } from "./db/schema"

// The desktop app (apps/desktop) signs in with the OAuth device flow: it asks
// for a code, opens /device?user_code=... in the browser, where the person
// approves it, and polls /api/auth/device/token until they do. The token is a
// session token, which the app sends as a bearer token to /api/mcp.
export const desktopClientId = "pohonkeluarga-desktop"

export const desktopDeviceAuthorization = deviceAuthorization({
  verificationUri: "/device",
  expiresIn: "10m",
  interval: "2s",
  validateClient: (clientId) => clientId === desktopClientId,
})

function bearer(headers: Headers | undefined): string {
  const header = headers?.get("authorization") ?? ""
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : ""
}

// POST /api/auth/desktop/sign-out ends the session the desktop app holds.
export const desktopSignOut = {
  id: "desktop-sign-out",
  endpoints: {
    desktopSignOut: createAuthEndpoint("/desktop/sign-out", { method: "POST", requireHeaders: true }, async (ctx) => {
      const token = bearer(ctx.headers)
      if (!token) throw new APIError("UNAUTHORIZED")
      await ctx.context.internalAdapter.deleteSession(token)
      return ctx.json({ success: true })
    }),
  },
} satisfies BetterAuthPlugin

// The user of a session token from the device flow, while the session lasts.
export async function userForSessionToken(token: string): Promise<SessionUser | null> {
  if (!token || token.startsWith("pk_")) return null
  const db = await getDb()
  const rows = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(session)
    .innerJoin(user, eq(user.id, session.userId))
    .where(and(eq(session.token, token), gt(session.expiresAt, new Date())))
  return rows[0] ?? null
}
