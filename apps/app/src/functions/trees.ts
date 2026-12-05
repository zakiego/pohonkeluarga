import { createServerFn } from "@tanstack/react-start"
import { and, count, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import { requireTreeRole } from "@/server/access"
import { getSessionUser, requireUser } from "@/server/auth"
import { getDb } from "@/server/db/client"
import { parentChild, partnership, person, tree, treeInvite, treeMember } from "@/server/db/schema"
import { newId } from "@/server/ids"

const treeName = z.string().trim().min(1).max(80)

export const getViewer = createServerFn({ method: "GET" }).handler(async () => getSessionUser())

export const listTrees = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireUser()
  const db = await getDb()
  const rows = await db
    .select({ id: tree.id, name: tree.name, role: treeMember.role, updatedAt: tree.updatedAt })
    .from(treeMember)
    .innerJoin(tree, eq(tree.id, treeMember.treeId))
    .where(eq(treeMember.userId, user.id))
    .orderBy(tree.name)
  if (rows.length === 0) return []
  const counts = await db
    .select({ treeId: person.treeId, people: count() })
    .from(person)
    .where(
      inArray(
        person.treeId,
        rows.map((r) => r.id),
      ),
    )
    .groupBy(person.treeId)
  const byTree = new Map(counts.map((c) => [c.treeId, c.people]))
  return rows.map((r) => ({ ...r, people: byTree.get(r.id) ?? 0 }))
})

export const createTree = createServerFn({ method: "POST" })
  .validator(z.object({ name: treeName }))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()
    const id = newId()
    await db.batch([
      db.insert(tree).values({ id, name: data.name, createdBy: user.id }),
      db.insert(treeMember).values({ treeId: id, userId: user.id, role: "owner" }),
    ])
    return { id }
  })

export const renameTree = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), name: treeName }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "owner")
    await db.update(tree).set({ name: data.name }).where(eq(tree.id, data.treeId))
  })

export const setRootPerson = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), personId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "editor")
    const found = await db.query.person.findFirst({
      where: and(eq(person.id, data.personId), eq(person.treeId, data.treeId)),
    })
    if (!found) return
    await db.update(tree).set({ rootPersonId: data.personId }).where(eq(tree.id, data.treeId))
  })

export const deleteTree = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "owner")
    // Explicit deletes instead of ON DELETE CASCADE: SQLite only enforces
    // foreign keys when each connection turns them on.
    await db.batch([
      db.delete(parentChild).where(eq(parentChild.treeId, data.treeId)),
      db.delete(partnership).where(eq(partnership.treeId, data.treeId)),
      db.delete(person).where(eq(person.treeId, data.treeId)),
      db.delete(treeInvite).where(eq(treeInvite.treeId, data.treeId)),
      db.delete(treeMember).where(eq(treeMember.treeId, data.treeId)),
      db.delete(tree).where(eq(tree.id, data.treeId)),
    ])
  })
