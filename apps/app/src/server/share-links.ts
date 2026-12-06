import { and, desc, eq, gt, isNull, or } from "drizzle-orm"
import type { TreeAccess } from "./access"
import type { Db } from "./db/client"
import { treeShareLink } from "./db/schema"
import { hashToken, newId, newToken } from "./ids"
import { readTree } from "./people"

// How long a new link lasts, in days. Null never expires.
export const shareLinkDurations = ["1", "7", "30", "never"] as const
export type ShareLinkDuration = (typeof shareLinkDurations)[number]

const day = 24 * 60 * 60 * 1000

export function expiryFor(duration: ShareLinkDuration, now = new Date()): Date | null {
  return duration === "never" ? null : new Date(now.getTime() + Number(duration) * day)
}

export async function listShareLinks(db: Db, treeId: string) {
  return db
    .select({ id: treeShareLink.id, role: treeShareLink.role, expiresAt: treeShareLink.expiresAt, createdAt: treeShareLink.createdAt })
    .from(treeShareLink)
    .where(eq(treeShareLink.treeId, treeId))
    .orderBy(desc(treeShareLink.createdAt))
}

// Returns the token once. Only its hash is stored, so a lost link means a new
// one.
export async function createShareLink(access: TreeAccess, treeId: string, duration: ShareLinkDuration, now = new Date()) {
  const { token, hash } = newToken()
  const expiresAt = expiryFor(duration, now)
  await access.db.insert(treeShareLink).values({
    id: newId(),
    treeId,
    role: "viewer",
    tokenHash: hash,
    createdBy: access.user.id,
    expiresAt,
  })
  return { token, expiresAt }
}

export async function revokeShareLink(db: Db, treeId: string, linkId: string) {
  await db.delete(treeShareLink).where(and(eq(treeShareLink.id, linkId), eq(treeShareLink.treeId, treeId)))
}

// The link behind a token, if it's still open. A revoked link is deleted, so
// a missing row and an expired one look the same to the visitor.
export async function findOpenShareLink(db: Db, token: string, now = new Date()) {
  return db.query.treeShareLink.findFirst({
    where: and(
      eq(treeShareLink.tokenHash, hashToken(token)),
      or(isNull(treeShareLink.expiresAt), gt(treeShareLink.expiresAt, now)),
    ),
  })
}

// The tree as a viewer sees it, for whoever holds an open link. The tree id
// stays out, so the page can't be turned into a member's URL.
export async function readSharedTree(db: Db, token: string, now = new Date()) {
  const link = await findOpenShareLink(db, token, now)
  if (!link) return null
  const access = { db, user: { id: link.createdBy }, role: "viewer" } as unknown as TreeAccess
  const { tree, ...rest } = await readTree(access, link.treeId)
  return { ...rest, role: "viewer" as const, tree: { name: tree.name, rootPersonId: tree.rootPersonId }, expiresAt: link.expiresAt }
}
