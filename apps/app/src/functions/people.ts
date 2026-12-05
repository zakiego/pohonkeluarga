import { createServerFn } from "@tanstack/react-start"
import { and, eq, or } from "drizzle-orm"
import { z } from "zod"
import { indexFamily, orderedPair, parentLinkProblem } from "@/lib/family"
import { isPartialDate } from "@/lib/partial-date"
import { AppError, requireTreeRole, type TreeAccess } from "@/server/access"
import { genders, parentChild, parentKinds, partnership, partnershipEnds, person, tree } from "@/server/db/schema"
import { runBatch, type Write } from "@/server/db/client"
import { newId } from "@/server/ids"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null))
const partialDate = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isPartialDate(v), { message: "invalid_date" })

const personFields = z.object({
  name: z.string().trim().min(1).max(120),
  nickname: optionalText(60),
  gender: z.enum(genders),
  birthDate: partialDate,
  birthPlace: optionalText(120),
  deceased: z.boolean(),
  deathDate: partialDate,
  deathPlace: optionalText(120),
  notes: optionalText(4000),
})

export type PersonFields = z.input<typeof personFields>

// Everything the tree view needs in one read. A family tree is small enough
// (hundreds of people, rarely thousands) to send whole.
export const getTreeData = createServerFn({ method: "GET" })
  .validator(z.object({ treeId: z.string() }))
  .handler(async ({ data }) => {
    const { db, role } = await requireTreeRole(data.treeId, "viewer")
    const [treeRow, people, links, partnerships] = await Promise.all([
      db.query.tree.findFirst({ where: eq(tree.id, data.treeId) }),
      db.query.person.findMany({ where: eq(person.treeId, data.treeId), orderBy: person.name }),
      db.query.parentChild.findMany({ where: eq(parentChild.treeId, data.treeId) }),
      db.query.partnership.findMany({ where: eq(partnership.treeId, data.treeId) }),
    ])
    if (!treeRow) throw new AppError("not_found")
    return {
      tree: { id: treeRow.id, name: treeRow.name, rootPersonId: treeRow.rootPersonId },
      role,
      people: people.map(({ treeId: _treeId, createdAt: _c, updatedAt: _u, ...rest }) => rest),
      links: links.map(({ id, parentId, childId, kind }) => ({ id, parentId, childId, kind })),
      partnerships: partnerships.map(({ id, personAId, personBId, startDate, endDate, endReason }) => ({
        id,
        personAId,
        personBId,
        startDate,
        endDate,
        endReason,
      })),
    }
  })

export type TreeData = Awaited<ReturnType<typeof getTreeData>>
export type TreePerson = TreeData["people"][number]

async function requirePerson(access: TreeAccess, treeId: string, personId: string) {
  const found = await access.db.query.person.findFirst({
    where: and(eq(person.id, personId), eq(person.treeId, treeId)),
  })
  if (!found) throw new AppError("not_found")
  return found
}

async function loadIndex(access: TreeAccess, treeId: string) {
  const [links, partnerships] = await Promise.all([
    access.db.query.parentChild.findMany({ where: eq(parentChild.treeId, treeId) }),
    access.db.query.partnership.findMany({ where: eq(partnership.treeId, treeId) }),
  ])
  return indexFamily(links, partnerships)
}

const relation = z
  .object({
    type: z.enum(["parent", "child", "partner"]),
    personId: z.string(),
  })
  .optional()

export const createPerson = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), person: personFields, relation }))
  .handler(async ({ data }) => {
    const access = await requireTreeRole(data.treeId, "editor")
    const { db } = access
    const id = newId()
    const fields = data.person
    const writes: Write[] = [
      db.insert(person).values({
        id,
        treeId: data.treeId,
        ...fields,
        deathDate: fields.deceased ? fields.deathDate : null,
        deathPlace: fields.deceased ? fields.deathPlace : null,
      }),
    ]
    const treeRow = await db.query.tree.findFirst({ where: eq(tree.id, data.treeId) })
    if (treeRow && !treeRow.rootPersonId) {
      writes.push(db.update(tree).set({ rootPersonId: id }).where(eq(tree.id, data.treeId)))
    }
    if (data.relation) {
      const other = await requirePerson(access, data.treeId, data.relation.personId)
      if (data.relation.type === "partner") {
        const [a, b] = orderedPair(id, other.id)
        writes.push(db.insert(partnership).values({ id: newId(), treeId: data.treeId, personAId: a, personBId: b }))
      } else {
        const index = await loadIndex(access, data.treeId)
        const parentId = data.relation.type === "parent" ? id : other.id
        const childId = data.relation.type === "parent" ? other.id : id
        const problem = parentLinkProblem(index, parentId, childId, "biological")
        if (problem) throw new AppError("invalid", problem)
        writes.push(
          db.insert(parentChild).values({ id: newId(), treeId: data.treeId, parentId, childId, kind: "biological" }),
        )
      }
    }
    await runBatch(db, writes)
    return { id }
  })

export const updatePerson = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), personId: z.string(), person: personFields }))
  .handler(async ({ data }) => {
    const access = await requireTreeRole(data.treeId, "editor")
    await requirePerson(access, data.treeId, data.personId)
    const fields = data.person
    await access.db
      .update(person)
      .set({
        ...fields,
        deathDate: fields.deceased ? fields.deathDate : null,
        deathPlace: fields.deceased ? fields.deathPlace : null,
      })
      .where(eq(person.id, data.personId))
  })

export const deletePerson = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), personId: z.string() }))
  .handler(async ({ data }) => {
    const access = await requireTreeRole(data.treeId, "editor")
    const { db } = access
    await requirePerson(access, data.treeId, data.personId)
    const id = data.personId
    const treeRow = await db.query.tree.findFirst({ where: eq(tree.id, data.treeId) })
    const writes: Write[] = [
      db.delete(parentChild).where(or(eq(parentChild.parentId, id), eq(parentChild.childId, id))),
      db.delete(partnership).where(or(eq(partnership.personAId, id), eq(partnership.personBId, id))),
      db.delete(person).where(eq(person.id, id)),
    ]
    if (treeRow?.rootPersonId === id) {
      writes.push(db.update(tree).set({ rootPersonId: null }).where(eq(tree.id, data.treeId)))
    }
    await runBatch(db, writes)
  })

export const addParentLink = createServerFn({ method: "POST" })
  .validator(
    z.object({ treeId: z.string(), parentId: z.string(), childId: z.string(), kind: z.enum(parentKinds) }),
  )
  .handler(async ({ data }) => {
    const access = await requireTreeRole(data.treeId, "editor")
    await requirePerson(access, data.treeId, data.parentId)
    await requirePerson(access, data.treeId, data.childId)
    const problem = parentLinkProblem(await loadIndex(access, data.treeId), data.parentId, data.childId, data.kind)
    if (problem) throw new AppError("invalid", problem)
    await access.db.insert(parentChild).values({
      id: newId(),
      treeId: data.treeId,
      parentId: data.parentId,
      childId: data.childId,
      kind: data.kind,
    })
  })

export const updateParentLink = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), linkId: z.string(), kind: z.enum(parentKinds) }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "editor")
    await db
      .update(parentChild)
      .set({ kind: data.kind })
      .where(and(eq(parentChild.id, data.linkId), eq(parentChild.treeId, data.treeId)))
  })

export const removeParentLink = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), linkId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "editor")
    await db.delete(parentChild).where(and(eq(parentChild.id, data.linkId), eq(parentChild.treeId, data.treeId)))
  })

const partnershipFields = z.object({
  startDate: partialDate,
  endDate: partialDate,
  endReason: z.enum(partnershipEnds).nullish().transform((v) => v ?? null),
})

export const addPartnership = createServerFn({ method: "POST" })
  .validator(
    z.object({ treeId: z.string(), personId: z.string(), partnerId: z.string() }).merge(partnershipFields),
  )
  .handler(async ({ data }) => {
    const access = await requireTreeRole(data.treeId, "editor")
    if (data.personId === data.partnerId) throw new AppError("invalid", "self")
    await requirePerson(access, data.treeId, data.personId)
    await requirePerson(access, data.treeId, data.partnerId)
    const [a, b] = orderedPair(data.personId, data.partnerId)
    const existing = await access.db.query.partnership.findFirst({
      where: and(eq(partnership.personAId, a), eq(partnership.personBId, b)),
    })
    if (existing) throw new AppError("invalid", "exists")
    await access.db.insert(partnership).values({
      id: newId(),
      treeId: data.treeId,
      personAId: a,
      personBId: b,
      startDate: data.startDate,
      endDate: data.endDate,
      endReason: data.endReason,
    })
  })

export const updatePartnership = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), partnershipId: z.string() }).merge(partnershipFields))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "editor")
    await db
      .update(partnership)
      .set({ startDate: data.startDate, endDate: data.endDate, endReason: data.endReason })
      .where(and(eq(partnership.id, data.partnershipId), eq(partnership.treeId, data.treeId)))
  })

export const removePartnership = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), partnershipId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "editor")
    await db
      .delete(partnership)
      .where(and(eq(partnership.id, data.partnershipId), eq(partnership.treeId, data.treeId)))
  })
