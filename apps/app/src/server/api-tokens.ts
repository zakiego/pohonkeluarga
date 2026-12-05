import { randomBytes } from "node:crypto"
import { eq } from "drizzle-orm"
import type { SessionUser } from "./auth"
import { getDb } from "./db/client"
import { apiToken, user } from "./db/schema"
import { hashToken, newId } from "./ids"

const PREFIX = "pk_"

export async function createApiToken(userId: string, name: string) {
  const token = PREFIX + randomBytes(24).toString("base64url")
  const db = await getDb()
  const id = newId()
  await db.insert(apiToken).values({ id, userId, name, tokenHash: hashToken(token), prefix: token.slice(0, 8) })
  return { id, token }
}

// The user a bearer token belongs to, or null. Updates last-used at most once
// a minute, so a busy agent doesn't write on every call.
export async function userForToken(token: string): Promise<SessionUser | null> {
  if (!token.startsWith(PREFIX)) return null
  const db = await getDb()
  const rows = await db
    .select({ id: user.id, name: user.name, email: user.email, tokenId: apiToken.id, lastUsedAt: apiToken.lastUsedAt })
    .from(apiToken)
    .innerJoin(user, eq(user.id, apiToken.userId))
    .where(eq(apiToken.tokenHash, hashToken(token)))
  const row = rows[0]
  if (!row) return null
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db.update(apiToken).set({ lastUsedAt: new Date() }).where(eq(apiToken.id, row.tokenId))
  }
  return { id: row.id, name: row.name, email: row.email }
}
