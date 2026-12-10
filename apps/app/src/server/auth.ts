import { APIError, betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { tanstackStartCookies } from "better-auth/tanstack-start"
import { getRequestHeaders } from "@tanstack/react-start/server"
import { and, isNull, sql } from "drizzle-orm"
import { config } from "./config"
import { getDb, type Db } from "./db/client"
import { desktopDeviceAuthorization, desktopSignOut } from "./desktop-auth"
import * as schema from "./db/schema"

type PasswordHooks = Awaited<ReturnType<typeof passwordHooks>>

// The Workers build hashes passwords in a Durable Object (password-workers.ts).
// Everywhere else Better Auth hashes them itself.
async function passwordHooks() {
  return import.meta.env.WORKERS ? (await import("./password-workers")).passwordHooks() : undefined
}

function createAuth(db: Db, password: PasswordHooks) {
  return betterAuth({
    baseURL: config.publicUrl(),
    secret: config.authSecret(),
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      autoSignIn: true,
      password,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (config.signup() === "open") return
            // Invite-only: the email needs a pending invite to some tree.
            const invite = await db.query.treeInvite.findFirst({
              where: and(
                sql`lower(${schema.treeInvite.email}) = ${user.email.toLowerCase()}`,
                isNull(schema.treeInvite.acceptedAt),
              ),
            })
            if (!invite) throw new APIError("FORBIDDEN", { message: "signup_invite_only" })
          },
        },
      },
    },
    plugins: [desktopDeviceAuthorization, desktopSignOut, tanstackStartCookies()],
  })
}

export type Auth = ReturnType<typeof createAuth>

let auth: Promise<Auth> | undefined

export function getAuth(): Promise<Auth> {
  auth ??= Promise.all([getDb(), passwordHooks()]).then(([db, password]) => createAuth(db, password))
  auth.catch(() => {
    auth = undefined
  })
  return auth
}

export type SessionUser = { id: string; name: string; email: string }

// The signed-in user for the current request, or null.
export async function getSessionUser(): Promise<SessionUser | null> {
  const instance = await getAuth()
  const result = await instance.api.getSession({ headers: getRequestHeaders() as HeadersInit as Headers })
  if (!result) return null
  return { id: result.user.id, name: result.user.name, email: result.user.email }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new Response("unauthorized", { status: 401 })
  return user
}

