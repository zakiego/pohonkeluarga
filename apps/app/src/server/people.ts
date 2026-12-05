// The rules for reading and changing people and their links. The server
// functions (the app) and the MCP tools both call these after an access check.
import { and, eq, inArray, or, sql } from "drizzle-orm"
import { z } from "zod"
import { indexFamily, orderedPair, parentLinkProblem } from "@/lib/family"
import { isPartialDate } from "@/lib/partial-date"
import { AppError, type TreeAccess } from "./access"
import { type Db, runBatch, type Write } from "./db/client"
import { genders, parentChild, parentKinds, partnership, partnershipEnds, person, tree } from "./db/schema"
import { newId } from "./ids"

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

// Trimmed, blanks dropped, and each nickname kept once (ignoring case), in the
// order given. The first one is the main nickname.
export const nicknameList = z
  .array(z.string().trim().max(60))
  .max(20)
  .default([])
  .transform((list) => {
    const seen = new Set<string>()
    return list.filter((n) => {
      const key = n.toLowerCase()
      if (!n || seen.has(key)) return false
      seen.add(key)
      return true
    })
  })

export const personFields = z.object({
  name: z.string().trim().min(1).max(120),
  nicknames: nicknameList,
  gender: z.enum(genders),
  birthDate: partialDate,
  birthOrder: z
    .number()
    .int()
    .min(1)
    .max(99)
    .nullish()
    .transform((v) => v ?? null),
  birthPlace: optionalText(120),
  deceased: z.boolean(),
  deathDate: partialDate,
  deathPlace: optionalText(120),
  notes: optionalText(4000),
})

export type PersonFields = z.output<typeof personFields>
export type PersonInput = z.input<typeof personFields>

export const relationInput = z
  .object({
    type: z.enum(["parent", "child", "partner"]),
    personId: z.string(),
  })
  .optional()

export const partnershipFields = z.object({
  startDate: partialDate,
  endDate: partialDate,
  endReason: z
    .enum(partnershipEnds)
    .nullish()
    .transform((v) => v ?? null),
})

export const parentKind = z.enum(parentKinds)

// Everything the tree view needs in one read. A family tree is small enough
// (hundreds of people, rarely thousands) to send whole.
export async function readTree(access: TreeAccess, treeId: string) {
  const { db } = access
  const [treeRow, people, links, partnerships] = await Promise.all([
    db.query.tree.findFirst({ where: eq(tree.id, treeId) }),
    db.query.person.findMany({ where: eq(person.treeId, treeId), orderBy: person.name }),
    db.query.parentChild.findMany({ where: eq(parentChild.treeId, treeId) }),
    db.query.partnership.findMany({ where: eq(partnership.treeId, treeId) }),
  ])
  if (!treeRow) throw new AppError("not_found")
  return {
    tree: { id: treeRow.id, name: treeRow.name, rootPersonId: treeRow.rootPersonId },
    role: access.role,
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
}

export async function requirePerson(access: TreeAccess, treeId: string, personId: string) {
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

function cleanDeath(fields: PersonFields): PersonFields {
  return {
    ...fields,
    deathDate: fields.deceased ? fields.deathDate : null,
    deathPlace: fields.deceased ? fields.deathPlace : null,
  }
}

export async function createPerson(
  access: TreeAccess,
  treeId: string,
  fields: PersonFields,
  relation?: { type: "parent" | "child" | "partner"; personId: string },
) {
  const { db } = access
  const id = newId()
  const writes: Write[] = [db.insert(person).values({ id, treeId, ...cleanDeath(fields) })]
  const treeRow = await db.query.tree.findFirst({ where: eq(tree.id, treeId) })
  if (treeRow && !treeRow.rootPersonId) {
    writes.push(db.update(tree).set({ rootPersonId: id }).where(eq(tree.id, treeId)))
  }
  if (relation) {
    const other = await requirePerson(access, treeId, relation.personId)
    if (relation.type === "partner") {
      const [a, b] = orderedPair(id, other.id)
      writes.push(db.insert(partnership).values({ id: newId(), treeId, personAId: a, personBId: b }))
    } else {
      const index = await loadIndex(access, treeId)
      const parentId = relation.type === "parent" ? id : other.id
      const childId = relation.type === "parent" ? other.id : id
      const problem = parentLinkProblem(index, parentId, childId, "biological")
      if (problem) throw new AppError("invalid", problem)
      writes.push(db.insert(parentChild).values({ id: newId(), treeId, parentId, childId, kind: "biological" }))
    }
  }
  await runBatch(db, writes)
  return { id }
}

export async function updatePerson(access: TreeAccess, treeId: string, personId: string, fields: PersonFields) {
  await requirePerson(access, treeId, personId)
  await access.db.update(person).set(cleanDeath(fields)).where(eq(person.id, personId))
}

export async function deletePerson(access: TreeAccess, treeId: string, personId: string) {
  const { db } = access
  await requirePerson(access, treeId, personId)
  const treeRow = await db.query.tree.findFirst({ where: eq(tree.id, treeId) })
  const writes: Write[] = [
    db.delete(parentChild).where(or(eq(parentChild.parentId, personId), eq(parentChild.childId, personId))),
    db.delete(partnership).where(or(eq(partnership.personAId, personId), eq(partnership.personBId, personId))),
    db.delete(person).where(eq(person.id, personId)),
  ]
  if (treeRow?.rootPersonId === personId) {
    writes.push(db.update(tree).set({ rootPersonId: null }).where(eq(tree.id, treeId)))
  }
  await runBatch(db, writes)
}

export async function addParentLink(
  access: TreeAccess,
  treeId: string,
  parentId: string,
  childId: string,
  kind: z.output<typeof parentKind>,
) {
  await requirePerson(access, treeId, parentId)
  await requirePerson(access, treeId, childId)
  const problem = parentLinkProblem(await loadIndex(access, treeId), parentId, childId, kind)
  if (problem) throw new AppError("invalid", problem)
  await access.db.insert(parentChild).values({ id: newId(), treeId, parentId, childId, kind })
}

export async function addPartnership(
  access: TreeAccess,
  treeId: string,
  personId: string,
  partnerId: string,
  fields: z.output<typeof partnershipFields>,
) {
  if (personId === partnerId) throw new AppError("invalid", "self")
  await requirePerson(access, treeId, personId)
  await requirePerson(access, treeId, partnerId)
  const [a, b] = orderedPair(personId, partnerId)
  const existing = await access.db.query.partnership.findFirst({
    where: and(eq(partnership.personAId, a), eq(partnership.personBId, b)),
  })
  if (existing) throw new AppError("invalid", "exists")
  await access.db.insert(partnership).values({ id: newId(), treeId, personAId: a, personBId: b, ...fields })
}

// The partnership between two people, given in either order.
export async function findPartnership(access: TreeAccess, treeId: string, personId: string, partnerId: string) {
  const [a, b] = orderedPair(personId, partnerId)
  const found = await access.db.query.partnership.findFirst({
    where: and(eq(partnership.treeId, treeId), eq(partnership.personAId, a), eq(partnership.personBId, b)),
  })
  if (!found) throw new AppError("not_found")
  return found
}

// Replaces a partnership's dates and end reason. The app's marriage edit and
// the update_partnership tool both end here.
export async function updatePartnership(
  access: TreeAccess,
  treeId: string,
  partnershipId: string,
  fields: z.output<typeof partnershipFields>,
) {
  const updated = await access.db
    .update(partnership)
    .set({ startDate: fields.startDate, endDate: fields.endDate, endReason: fields.endReason })
    .where(and(eq(partnership.id, partnershipId), eq(partnership.treeId, treeId)))
    .returning({ id: partnership.id })
  if (updated.length === 0) throw new AppError("not_found")
}

// People whose name or any nickname contains the query, ignoring case, in the
// given trees. Used by find_people; the caller has already limited treeIds to
// trees the user can see.
export async function findPeople(db: Db, treeIds: string[], query: string, limit = 50) {
  if (treeIds.length === 0) return []
  const q = `%${escapeLike(query.trim().toLowerCase())}%`
  return db
    .select({ id: person.id, treeId: person.treeId, name: person.name, nicknames: person.nicknames, birthDate: person.birthDate })
    .from(person)
    .where(
      and(
        inArray(person.treeId, treeIds),
        sql`(lower(${person.name}) like ${q} escape '\\' or exists (select 1 from json_each(${person.nicknames}) where lower(json_each.value) like ${q} escape '\\'))`,
      ),
    )
    .orderBy(person.name)
    .limit(limit)
}

function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`)
}
