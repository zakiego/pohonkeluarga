// The rules for reading and changing people and their links. The server
// functions (the app) and the MCP tools both call these after an access check.
import { and, eq, inArray, or, sql } from "drizzle-orm"
import { z } from "zod"
import {
  birthOrderProblem,
  indexFamily,
  lifeDateProblem,
  orderedPair,
  linkPartnerProblem,
  parentLinkProblem,
  partnerProblem,
  partnershipDateProblem,
  type FamilyIndex,
  type ParentLink,
} from "@/lib/family"
import { isPartialDate } from "@/lib/partial-date"
import { compareNames, maxUnknown } from "@/lib/person"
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

// A blank name is a person known to exist whose name isn't known, like the
// two children of an uncle when only the third is known.
export const personFields = z.object({
  name: z.string().trim().max(120).default(""),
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
    // For a parent or child: how they're linked. For a partner: how the
    // marriage ended, if it did.
    kind: z.enum(parentKinds).optional(),
    endReason: z.enum(partnershipEnds).nullish(),
  })
  .optional()

export type RelationInput = NonNullable<z.output<typeof relationInput>>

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
    db.query.person.findMany({ where: eq(person.treeId, treeId) }),
    db.query.parentChild.findMany({ where: eq(parentChild.treeId, treeId) }),
    db.query.partnership.findMany({ where: eq(partnership.treeId, treeId) }),
  ])
  if (!treeRow) throw new AppError("not_found")
  return {
    tree: { id: treeRow.id, name: treeRow.name, rootPersonId: treeRow.rootPersonId },
    role: access.role,
    people: people.sort(compareNames).map(({ treeId: _treeId, createdAt: _c, updatedAt: _u, ...rest }) => rest),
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

// The tree's links, leaving out one parent link when given, to judge a
// change as if that link were already gone.
async function loadIndex(access: TreeAccess, treeId: string, withoutLinkId?: string) {
  const [links, partnerships] = await Promise.all([
    access.db.query.parentChild.findMany({ where: eq(parentChild.treeId, treeId) }),
    access.db.query.partnership.findMany({ where: eq(partnership.treeId, treeId) }),
  ])
  return indexFamily(
    links.filter((l) => l.id !== withoutLinkId),
    partnerships,
  )
}

function cleanDeath(fields: PersonFields): PersonFields {
  return {
    ...fields,
    deathDate: fields.deceased ? fields.deathDate : null,
    deathPlace: fields.deceased ? fields.deathPlace : null,
  }
}

// Birth dates of everyone in a tree, for the birth order check.
async function birthDates(access: TreeAccess, treeId: string) {
  const rows = await access.db
    .select({ id: person.id, birthDate: person.birthDate })
    .from(person)
    .where(eq(person.treeId, treeId))
  return new Map(rows.map((r) => [r.id, r.birthDate]))
}

// A person's new birth date against their biological parents and children.
function birthOrderAround(index: FamilyIndex, births: Map<string, string | null>, personId: string, birthDate: string | null) {
  const biological = (links: ParentLink[] | undefined) => (links ?? []).filter((l) => l.kind === "biological")
  for (const l of biological(index.parentsOf.get(personId))) {
    const problem = birthOrderProblem(births.get(l.parentId) ?? null, birthDate)
    if (problem) return problem
  }
  for (const l of biological(index.childrenOf.get(personId))) {
    const problem = birthOrderProblem(birthDate, births.get(l.childId) ?? null)
    if (problem) return problem
  }
  return null
}

export async function createPerson(
  access: TreeAccess,
  treeId: string,
  fields: PersonFields,
  relation?: { type: "parent" | "child" | "partner"; personId: string; kind?: RelationInput["kind"]; endReason?: RelationInput["endReason"] },
) {
  const { db } = access
  const id = newId()
  const clean = cleanDeath(fields)
  const lifeProblem = lifeDateProblem(clean.birthDate, clean.deathDate)
  if (lifeProblem) throw new AppError("invalid", lifeProblem)
  const writes: Write[] = [db.insert(person).values({ id, treeId, ...clean })]
  const treeRow = await db.query.tree.findFirst({ where: eq(tree.id, treeId) })
  if (treeRow && !treeRow.rootPersonId) {
    writes.push(db.update(tree).set({ rootPersonId: id }).where(eq(tree.id, treeId)))
  }
  if (relation) {
    const other = await requirePerson(access, treeId, relation.personId)
    if (relation.type === "partner") {
      const [a, b] = orderedPair(id, other.id)
      writes.push(
        db.insert(partnership).values({ id: newId(), treeId, personAId: a, personBId: b, endReason: relation.endReason ?? null }),
      )
    } else {
      const kind = relation.kind ?? "biological"
      const index = await loadIndex(access, treeId)
      const parentId = relation.type === "parent" ? id : other.id
      const childId = relation.type === "parent" ? other.id : id
      const problem =
        parentLinkProblem(index, parentId, childId, kind) ??
        (kind === "biological"
          ? relation.type === "parent"
            ? birthOrderProblem(fields.birthDate, other.birthDate)
            : birthOrderProblem(other.birthDate, fields.birthDate)
          : null)
      if (problem) throw new AppError("invalid", problem)
      writes.push(db.insert(parentChild).values({ id: newId(), treeId, parentId, childId, kind }))
    }
  }
  await runBatch(db, writes)
  return { id }
}

// Relatives who exist but aren't known: no name, no gender, no dates. Only
// children come several at a time, since a person has at most two
// biological parents and a list of nameless partners tells nobody anything.
export async function addUnknownRelatives(access: TreeAccess, treeId: string, relation: RelationInput, count: number) {
  if (!Number.isInteger(count) || count < 1 || count > maxUnknown) throw new AppError("invalid")
  if (count > 1 && relation.type !== "child") throw new AppError("invalid", "unknown_count")
  const blank = personFields.parse({ gender: "unknown", deceased: false })
  const ids: string[] = []
  for (let i = 0; i < count; i++) ids.push((await createPerson(access, treeId, blank, relation)).id)
  return { ids }
}

export async function updatePerson(access: TreeAccess, treeId: string, personId: string, fields: PersonFields) {
  const current = await requirePerson(access, treeId, personId)
  const clean = cleanDeath(fields)
  // Only a changed date is checked, so old data that breaks a rule doesn't
  // block an edit to someone's notes.
  if (clean.birthDate !== current.birthDate || clean.deathDate !== current.deathDate) {
    const problem = lifeDateProblem(clean.birthDate, clean.deathDate)
    if (problem) throw new AppError("invalid", problem)
  }
  if (clean.birthDate !== current.birthDate) {
    const [index, births] = await Promise.all([loadIndex(access, treeId), birthDates(access, treeId)])
    const problem = birthOrderAround(index, births, personId, clean.birthDate)
    if (problem) throw new AppError("invalid", problem)
  }
  await access.db.update(person).set(clean).where(eq(person.id, personId))
}

// A parent's children in the order the family wants, eldest first. Each gets
// birth order 1..n in one write. The list must be exactly that person's
// children, so a stale list (a child added or removed meanwhile) or someone
// else's child is refused rather than half applied.
export const childOrder = z.array(z.string()).min(1).max(99)

export async function setChildrenOrder(access: TreeAccess, treeId: string, personId: string, childIds: string[]) {
  const { db } = access
  await requirePerson(access, treeId, personId)
  const links = await db.query.parentChild.findMany({
    where: and(eq(parentChild.treeId, treeId), eq(parentChild.parentId, personId)),
  })
  const children = new Set(links.map((l) => l.childId))
  const given = new Set(childIds)
  if (given.size !== childIds.length || given.size !== children.size || childIds.some((id) => !children.has(id))) {
    throw new AppError("invalid", "children_changed")
  }
  await runBatch(
    db,
    childIds.map((id, i) =>
      db
        .update(person)
        .set({ birthOrder: i + 1 })
        .where(and(eq(person.id, id), eq(person.treeId, treeId))),
    ),
  )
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
  const parent = await requirePerson(access, treeId, parentId)
  const child = await requirePerson(access, treeId, childId)
  const index = await loadIndex(access, treeId)
  const id = newId()
  const problem =
    parentLinkProblem(index, parentId, childId, kind) ??
    (kind === "biological" ? birthOrderProblem(parent.birthDate, child.birthDate) : null) ??
    linkPartnerProblem(index, { id, parentId, childId, kind })
  if (problem) throw new AppError("invalid", problem)
  await access.db.insert(parentChild).values({ id, treeId, parentId, childId, kind })
}

// The parent link between two people, given as parent then child.
export async function findParentLink(access: TreeAccess, treeId: string, parentId: string, childId: string) {
  const found = await access.db.query.parentChild.findFirst({
    where: and(eq(parentChild.treeId, treeId), eq(parentChild.parentId, parentId), eq(parentChild.childId, childId)),
  })
  if (!found) throw new AppError("not_found")
  return found
}

// Removes one parent link and never a person. The app's link menu and the
// unlink_parent tool both end here.
export async function removeParentLink(access: TreeAccess, treeId: string, linkId: string) {
  await access.db.delete(parentChild).where(and(eq(parentChild.id, linkId), eq(parentChild.treeId, treeId)))
}

// Moves a child from one parent to another in one write, for a child linked
// to the wrong parent. The new link gets the same checks as addParentLink,
// judged as if the old link were already gone, so a refused move changes
// nothing. The kind defaults to the old link's.
export async function moveChild(
  access: TreeAccess,
  treeId: string,
  childId: string,
  fromParentId: string,
  toParentId: string,
  kind?: z.output<typeof parentKind>,
) {
  const old = await findParentLink(access, treeId, fromParentId, childId)
  if (fromParentId === toParentId) throw new AppError("invalid", "exists")
  const parent = await requirePerson(access, treeId, toParentId)
  const child = await requirePerson(access, treeId, childId)
  const index = await loadIndex(access, treeId, old.id)
  const link = { id: newId(), parentId: toParentId, childId, kind: kind ?? old.kind }
  const problem =
    parentLinkProblem(index, toParentId, childId, link.kind) ??
    (link.kind === "biological" ? birthOrderProblem(parent.birthDate, child.birthDate) : null) ??
    linkPartnerProblem(index, link)
  if (problem) throw new AppError("invalid", problem)
  const { db } = access
  await runBatch(db, [
    db.delete(parentChild).where(eq(parentChild.id, old.id)),
    db.insert(parentChild).values({ ...link, treeId }),
  ])
  return { kind: link.kind }
}

// Changes how a parent is linked: biological, adopted or step. Turning a link
// biological runs the same checks as adding one.
export async function updateParentLink(
  access: TreeAccess,
  treeId: string,
  linkId: string,
  kind: z.output<typeof parentKind>,
) {
  const link = await access.db.query.parentChild.findFirst({
    where: and(eq(parentChild.id, linkId), eq(parentChild.treeId, treeId)),
  })
  if (!link) throw new AppError("not_found")
  if (kind === "biological" && link.kind !== "biological") {
    const parent = await requirePerson(access, treeId, link.parentId)
    const child = await requirePerson(access, treeId, link.childId)
    const index = await loadIndex(access, treeId)
    const problem =
      parentLinkProblem(index, link.parentId, link.childId, kind, link.id) ??
      birthOrderProblem(parent.birthDate, child.birthDate) ??
      // Only a biological link makes siblings, so only this change can.
      linkPartnerProblem(index, { ...link, kind })
    if (problem) throw new AppError("invalid", problem)
  }
  await access.db.update(parentChild).set({ kind }).where(eq(parentChild.id, link.id))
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
  const problem =
    partnerProblem(await loadIndex(access, treeId), personId, partnerId) ??
    partnershipDateProblem(fields.startDate, fields.endDate)
  if (problem) throw new AppError("invalid", problem)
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

// Removes a partnership and never a person. The app's link menu and the
// unlink_partners tool both end here.
export async function removePartnership(access: TreeAccess, treeId: string, partnershipId: string) {
  await access.db.delete(partnership).where(and(eq(partnership.id, partnershipId), eq(partnership.treeId, treeId)))
}

// Replaces a partnership's dates and end reason. The app's link editor and
// the update_partnership tool both end here.
export async function updatePartnership(
  access: TreeAccess,
  treeId: string,
  partnershipId: string,
  fields: z.output<typeof partnershipFields>,
) {
  const problem = partnershipDateProblem(fields.startDate, fields.endDate)
  if (problem) throw new AppError("invalid", problem)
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
