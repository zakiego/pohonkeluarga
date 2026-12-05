import type { BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware } from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import { deviceAuthorization } from "better-auth/plugins/device-authorization"

// The desktop app (apps/desktop) signs in with the OAuth device flow: it asks
// for a code, opens /device?user_code=... in the browser, where the person
// approves it, and polls /api/auth/device/token until they do.
export const desktopClientId = "pohonkeluarga-desktop"

export const desktopDeviceAuthorization = deviceAuthorization({
  verificationUri: "/device",
  expiresIn: "10m",
  interval: "2s",
  validateClient: (clientId) => clientId === desktopClientId,
})

// The token response carries a bare session token. The desktop app shows the
// web app in its own web view, which signs in with the session cookie, so the
// response sets that cookie too, signed and named exactly as a browser sign-in
// would. The app copies it into its web view's cookie store.
export const desktopSessionCookie = {
  id: "desktop-session-cookie",
  hooks: {
    after: [
      {
        matcher: (ctx) => ctx.path === "/device/token",
        handler: createAuthMiddleware(async (ctx) => {
          const session = ctx.context.newSession
          if (session) await setSessionCookie(ctx, session)
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin
