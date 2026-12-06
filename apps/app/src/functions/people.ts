import { createServerFn } from "@tanstack/react-start"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { requireTreeRole } from "@/server/access"
import { parentChild, partnership } from "@/server/db/schema"
import { maxUnknown } from "@/lib/person"
import * as people from "@/server/people"

export type { PersonInput } from "@/server/people"

export const getTreeData = createServerFn({ method: "GET" })
  .validator(z.object({ treeId: z.string() }))
  .handler(async ({ data }) => people.readTree(await requireTreeRole(data.treeId, "viewer"), data.treeId))

export type TreeData = Awaited<ReturnType<typeof getTreeData>>
export type TreePerson = TreeData["people"][number]

export const createPerson = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), person: people.personFields, relation: people.relationInput }))
  .handler(async ({ data }) =>
    people.createPerson(await requireTreeRole(data.treeId, "editor"), data.treeId, data.person, data.relation),
  )

export const addUnknownRelatives = createServerFn({ method: "POST" })
  .validator(
    z.object({
      treeId: z.string(),
      relation: people.relationInput.unwrap(),
      count: z.number().int().min(1).max(maxUnknown),
    }),
  )
  .handler(async ({ data }) =>
    people.addUnknownRelatives(await requireTreeRole(data.treeId, "editor"), data.treeId, data.relation, data.count),
  )

export const updatePerson = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), personId: z.string(), person: people.personFields }))
  .handler(async ({ data }) =>
    people.updatePerson(await requireTreeRole(data.treeId, "editor"), data.treeId, data.personId, data.person),
  )

export const setChildrenOrder = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), personId: z.string(), childIds: people.childOrder }))
  .handler(async ({ data }) =>
    people.setChildrenOrder(await requireTreeRole(data.treeId, "editor"), data.treeId, data.personId, data.childIds),
  )

export const deletePerson = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), personId: z.string() }))
  .handler(async ({ data }) => people.deletePerson(await requireTreeRole(data.treeId, "editor"), data.treeId, data.personId))

export const addParentLink = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), parentId: z.string(), childId: z.string(), kind: people.parentKind }))
  .handler(async ({ data }) =>
    people.addParentLink(await requireTreeRole(data.treeId, "editor"), data.treeId, data.parentId, data.childId, data.kind),
  )

export const updateParentLink = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), linkId: z.string(), kind: people.parentKind }))
  .handler(async ({ data }) =>
    people.updateParentLink(await requireTreeRole(data.treeId, "editor"), data.treeId, data.linkId, data.kind),
  )

export const removeParentLink = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), linkId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "editor")
    await db.delete(parentChild).where(and(eq(parentChild.id, data.linkId), eq(parentChild.treeId, data.treeId)))
  })

export const addPartnership = createServerFn({ method: "POST" })
  .validator(
    z.object({ treeId: z.string(), personId: z.string(), partnerId: z.string() }).merge(people.partnershipFields),
  )
  .handler(async ({ data }) => {
    const { treeId, personId, partnerId, ...fields } = data
    await people.addPartnership(await requireTreeRole(treeId, "editor"), treeId, personId, partnerId, fields)
  })

export const updatePartnership = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), partnershipId: z.string() }).merge(people.partnershipFields))
  .handler(async ({ data }) => {
    const { treeId, partnershipId, ...fields } = data
    await people.updatePartnership(await requireTreeRole(treeId, "editor"), treeId, partnershipId, fields)
  })

export const removePartnership = createServerFn({ method: "POST" })
  .validator(z.object({ treeId: z.string(), partnershipId: z.string() }))
  .handler(async ({ data }) => {
    const { db } = await requireTreeRole(data.treeId, "editor")
    await db
      .delete(partnership)
      .where(and(eq(partnership.id, data.partnershipId), eq(partnership.treeId, data.treeId)))
  })
