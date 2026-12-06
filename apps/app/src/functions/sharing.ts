import { createServerFn } from "@tanstack/react-start"
import { and, eq, isNull, sql } from "drizzle-orm"
import { z } from "zod"
import { AppError, requireTreeRole } from "@/server/access"
import { requireUser } from "@/server/auth"
import { getDb } from "@/server/db/client"
import { roles, tree, treeInvite, treeMember, user } from "@/server/db/schema"
import { hashToken, newId, newToken } from "@/server/ids"
import * as shareLinks from "@/server/share-links"

export const listMembers = createServerFn({ method: "GET" })
  .validator(z.object({ treeId: z.string() }))
  .handler(async ({ data }) => {
    const { db, role, user: me } = await requireTreeRole(data.treeId, "viewer")
    const members = await db
      .select({ userId: user.id, name: user.name, email: user.email, role: treeMember.role })
      .from(treeMember)
      .innerJoin(user, eq(user.id, treeMember.userId))
      .where(eq(treeMember.treeId, data.treeId))
      .orderBy(user.name)
    // Only owners see pending invites.
    const invites =
      role === "owner"
        ? await db
            .select({ id: treeInvite.id, email: treeInvite.email, role: treeInvite.role, createdAt: treeInvite.createdAt })
            .from(treeInvite)
            .where(and(eq(treeInvite.treeId, data.treeId), isNull(treeInvite.acceptedAt)))
            .orderBy(treeInvite.createdAt)
        : []
    return { members, invites, role, me: me.id }
  })

// Returns the link token once. Only its hash is stored, so a lost link means
// a new invite.
export const createInvite = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), email: z.string().trim().toLowerCase().email(), role: z.enum(roles) }))
  .handler(async ({ data }) => {
    const { db, user: me } = await requireTreeRole(data.treeId, "owner")
    const already = await db
      .select({ userId: user.id })
      .from(treeMember)
      .innerJoin(user, eq(user.id, treeMember.userId))
      .where(and(eq(treeMember.treeId, data.treeId), sql`lower(${user.email}) = ${data.email}`))
    if (already.length) throw new AppError("conflict", "already_member")
    const { token, hash } = newToken()
    // One open invite per email: a new one replaces the old link.
    await db.batch([
      db
        .delete(treeInvite)
        .where(and(eq(treeInvite.treeId, data.treeId), eq(treeInvite.email, data.email), isNull(treeInvite.acceptedAt))),
      db.insert(treeInvite).values({
        id: newId(),
        treeId: data.treeId,
        email: data.email,
        role: data.role,
        tokenHash: hash,
        invitedBy: me.id,
      }),
    ])
    return { token }
  })

export const revokeInvite = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), inviteId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "owner")
    await db.delete(treeInvite).where(and(eq(treeInvite.id, data.inviteId), eq(treeInvite.treeId, data.treeId)))
  })

async function findOpenInvite(token: string) {
  const db = await getDb()
  const invite = await db.query.treeInvite.findFirst({
    where: and(eq(treeInvite.tokenHash, hashToken(token)), isNull(treeInvite.acceptedAt)),
  })
  return { db, invite }
}

// What the invite page shows before the person accepts. Needs a session, so
// a leaked link alone tells nobody which family it opens.
export const getInvite = createServerFn({ method: "GET" })
  .validator(z.object({ token: z.string().min(10) }))
  .handler(async ({ data }) => {
    const me = await requireUser()
    const { db, invite } = await findOpenInvite(data.token)
    if (!invite) return { status: "gone" as const }
    const [treeRow, inviter] = await Promise.all([
      db.query.tree.findFirst({ where: eq(tree.id, invite.treeId) }),
      db.query.user.findFirst({ where: eq(user.id, invite.invitedBy) }),
    ])
    const member = await db.query.treeMember.findFirst({
      where: and(eq(treeMember.treeId, invite.treeId), eq(treeMember.userId, me.id)),
    })
    return {
      status: member ? ("member" as const) : invite.email === me.email.toLowerCase() ? ("open" as const) : ("wrong_email" as const),
      treeId: invite.treeId,
      treeName: treeRow?.name ?? "",
      inviterName: inviter?.name ?? "",
      email: invite.email,
      role: invite.role,
    }
  })

export const acceptInvite = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(10) }))
  .handler(async ({ data }) => {
    const me = await requireUser()
    const { db, invite } = await findOpenInvite(data.token)
    if (!invite) throw new AppError("not_found")
    // The link is the secret, and the email ties it to one account, so a
    // forwarded link doesn't let someone else in.
    if (invite.email !== me.email.toLowerCase()) throw new AppError("forbidden", "wrong_email")
    await db.batch([
      db
        .insert(treeMember)
        .values({ treeId: invite.treeId, userId: me.id, role: invite.role })
        .onConflictDoNothing(),
      db.update(treeInvite).set({ acceptedAt: new Date() }).where(eq(treeInvite.id, invite.id)),
    ])
    return { treeId: invite.treeId }
  })

async function ownerCount(treeId: string) {
  const db = await getDb()
  const owners = await db.query.treeMember.findMany({
    where: and(eq(treeMember.treeId, treeId), eq(treeMember.role, "owner")),
  })
  return owners.length
}

export const updateMemberRole = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), userId: z.string(), role: z.enum(roles) }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "owner")
    const target = await db.query.treeMember.findFirst({
      where: and(eq(treeMember.treeId, data.treeId), eq(treeMember.userId, data.userId)),
    })
    if (!target) throw new AppError("not_found")
    // A tree always keeps at least one owner.
    if (target.role === "owner" && data.role !== "owner" && (await ownerCount(data.treeId)) <= 1) {
      throw new AppError("invalid", "last_owner")
    }
    await db
      .update(treeMember)
      .set({ role: data.role })
      .where(and(eq(treeMember.treeId, data.treeId), eq(treeMember.userId, data.userId)))
  })

export const removeMember = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), userId: z.string() }))
  .handler(async ({ data }) => {
    const access = await requireTreeRole(data.treeId, "viewer")
    const leaving = data.userId === access.user.id
    if (!leaving && access.role !== "owner") throw new AppError("forbidden")
    const target = await access.db.query.treeMember.findFirst({
      where: and(eq(treeMember.treeId, data.treeId), eq(treeMember.userId, data.userId)),
    })
    if (!target) throw new AppError("not_found")
    if (target.role === "owner" && (await ownerCount(data.treeId)) <= 1) throw new AppError("invalid", "last_owner")
    await access.db
      .delete(treeMember)
      .where(and(eq(treeMember.treeId, data.treeId), eq(treeMember.userId, data.userId)))
  })

// Read-only links that open a tree without an account.

export const listShareLinks = createServerFn({ method: "GET" })
  .validator(z.object({ treeId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "owner")
    return shareLinks.listShareLinks(db, data.treeId)
  })

export const createShareLink = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), duration: z.enum(shareLinks.shareLinkDurations) }))
  .handler(async ({ data }) => {
    const access = await requireTreeRole(data.treeId, "owner")
    return shareLinks.createShareLink(access, data.treeId, data.duration)
  })

export const revokeShareLink = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), linkId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "owner")
    await shareLinks.revokeShareLink(db, data.treeId, data.linkId)
  })

// No session needed: the token is the access. A dead link answers null, so
// the page can say so instead of erroring.
export const getSharedTree = createServerFn({ method: "GET" })
  .validator(z.object({ token: z.string().min(10).max(100) }))
  .handler(async ({ data }) => shareLinks.readSharedTree(await getDb(), data.token))
