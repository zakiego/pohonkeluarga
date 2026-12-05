import { createServerFn } from "@tanstack/react-start"
import { and, desc, eq } from "drizzle-orm"
import { z } from "zod"
import { createApiToken } from "@/server/api-tokens"
import { requireUser } from "@/server/auth"
import { config } from "@/server/config"
import { getDb } from "@/server/db/client"
import { apiToken } from "@/server/db/schema"

// The settings page: the MCP address and the user's tokens.
export const getMcpSettings = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireUser()
  const db = await getDb()
  const tokens = await db
    .select({
      id: apiToken.id,
      name: apiToken.name,
      prefix: apiToken.prefix,
      lastUsedAt: apiToken.lastUsedAt,
      createdAt: apiToken.createdAt,
    })
    .from(apiToken)
    .where(eq(apiToken.userId, me.id))
    .orderBy(desc(apiToken.createdAt))
  return { tokens, endpoint: `${config.publicUrl().replace(/\/$/, "")}/api/mcp` }
})

// Returns the token once. Only its hash is stored.
export const createToken = createServerFn({ method: "POST" })
  .validator(z.object({ name: z.string().trim().min(1).max(60) }))
  .handler(async ({ data }) => {
    const me = await requireUser()
    const { token } = await createApiToken(me.id, data.name)
    return { token }
  })

export const revokeToken = createServerFn({ method: "POST" })
  .validator(z.object({ tokenId: z.string() }))
  .handler(async ({ data }) => {
    const me = await requireUser()
    const db = await getDb()
    await db.delete(apiToken).where(and(eq(apiToken.id, data.tokenId), eq(apiToken.userId, me.id)))
  })
