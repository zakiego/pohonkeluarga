// A Model Context Protocol server over Streamable HTTP, stateless: each POST
// carries one JSON-RPC message and gets one JSON answer. It speaks only the
// parts of the protocol an agent needs for tools (initialize, ping,
// tools/list, tools/call), with no SDK dependency.
import { count, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import { translate } from "@/i18n/format"
import { childrenInOrder, eldestFirstIds } from "@/lib/age"
import { childIds, indexFamily, parentIds, partnerIds, siblingIds } from "@/lib/family"
import { kinshipFrom, kinshipKey } from "@/lib/kinship"
import { AppError, treeAccessFor } from "./access"
import type { SessionUser } from "./auth"
import { getDb } from "./db/client"
import { person, tree, treeMember } from "./db/schema"
import { newId } from "./ids"
import * as people from "./people"
import { treeView } from "./tree-view"

export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]

type Tool = {
  name: string
  description: string
  input: z.ZodType
  readOnly: boolean
  // Removes something. Only links ever: no tool deletes a person.
  destructive?: boolean
  run: (user: SessionUser, args: never) => Promise<unknown>
}

const id = z.string().min(1)
const optionalDate = z.string().optional().describe('A partial date: "1950", "1950-08" or "1950-08-17"')
const nullableDate = z.string().nullable().optional().describe('A partial date: "1950", "1950-08" or "1950-08-17". null clears it')

type PartnershipPatch = {
  start_date?: string | null
  end_date?: string | null
  end_reason?: "divorced" | "widowed" | null
}

function kinLabels(kind: Parameters<typeof kinshipKey>[0], gender: string) {
  const key = kinshipKey(kind, gender)
  return { en: translate("en", key), id: translate("id", key) }
}

async function loadTree(user: SessionUser, treeId: string, min: "viewer" | "editor") {
  const access = await treeAccessFor(user, treeId, min)
  const data = await people.readTree(access, treeId)
  return { access, data, index: indexFamily(data.links, data.partnerships) }
}

const personPatch = z.object({
  name: z.string().optional(),
  nicknames: z
    .array(z.string())
    .optional()
    .describe("Every nickname, main one first. Replaces the whole list; pass [] to clear it."),
  nickname: z.string().nullable().optional().describe("Deprecated: use nicknames. A single nickname, kept as a one-item list."),
  gender: z.enum(["male", "female", "unknown"]).optional(),
  birth_date: optionalDate,
  birth_order: z
    .number()
    .int()
    .min(1)
    .max(99)
    .nullable()
    .optional()
    .describe("Their place among their siblings, 1 for the eldest. Use it when birth dates aren't known; it wins over dates when sorting siblings. null clears it."),
  birth_place: z.string().nullable().optional(),
  deceased: z.boolean().optional(),
  death_date: optionalDate,
  death_place: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
})

type Patch = z.infer<typeof personPatch>

type AddRelation = {
  type: "parent" | "child" | "partner"
  person_id: string
  kind?: "biological" | "adopted" | "step"
  end_reason?: "divorced" | "widowed"
}

// nicknames wins when both are sent; the old nickname string still works as a
// one-item list.
function patchNicknames(patch: Patch, base?: people.PersonFields): string[] | undefined {
  if (patch.nicknames !== undefined) return patch.nicknames
  if (patch.nickname !== undefined) return patch.nickname ? [patch.nickname] : []
  return base?.nicknames
}

function toFields(patch: Patch, base?: people.PersonFields) {
  return people.personFields.parse({
    name: patch.name ?? base?.name,
    nicknames: patchNicknames(patch, base),
    gender: patch.gender ?? base?.gender ?? "unknown",
    birthDate: patch.birth_date !== undefined ? patch.birth_date : base?.birthDate,
    birthOrder: patch.birth_order !== undefined ? patch.birth_order : base?.birthOrder,
    birthPlace: patch.birth_place !== undefined ? patch.birth_place : base?.birthPlace,
    deceased: patch.deceased ?? base?.deceased ?? false,
    deathDate: patch.death_date !== undefined ? patch.death_date : base?.deathDate,
    deathPlace: patch.death_place !== undefined ? patch.death_place : base?.deathPlace,
    notes: patch.notes !== undefined ? patch.notes : base?.notes,
  })
}

const tools: Tool[] = [
  {
    name: "list_trees",
    description: "List the family trees you can see, with your role and how many people each has.",
    input: z.object({}),
    readOnly: true,
    run: async (user) => {
      const db = await getDb()
      const rows = await db
        .select({ id: tree.id, name: tree.name, role: treeMember.role, root_person_id: tree.rootPersonId })
        .from(treeMember)
        .innerJoin(tree, eq(tree.id, treeMember.treeId))
        .where(eq(treeMember.userId, user.id))
      if (rows.length === 0) return { trees: [] }
      const counts = await db
        .select({ treeId: person.treeId, n: count() })
        .from(person)
        .where(
          inArray(
            person.treeId,
            rows.map((r) => r.id),
          ),
        )
        .groupBy(person.treeId)
      const byTree = new Map(counts.map((c) => [c.treeId, c.n]))
      return { trees: rows.map((r) => ({ ...r, people: byTree.get(r.id) ?? 0 })) }
    },
  },
  {
    name: "create_tree",
    description: "Create a new family tree. You become its owner.",
    input: z.object({ name: z.string().trim().min(1).max(80) }),
    readOnly: false,
    run: async (user, args: { name: string }) => {
      const db = await getDb()
      const treeId = newId()
      await db.batch([
        db.insert(tree).values({ id: treeId, name: args.name, createdBy: user.id }),
        db.insert(treeMember).values({ treeId, userId: user.id, role: "owner" }),
      ])
      return { id: treeId }
    },
  },
  {
    name: "find_people",
    description: "Search people by name or any of their nicknames across your trees, or in one tree.",
    input: z.object({ query: z.string().min(1), tree_id: id.optional() }),
    readOnly: true,
    run: async (user, args: { query: string; tree_id?: string }) => {
      const db = await getDb()
      const memberships = await db.query.treeMember.findMany({ where: eq(treeMember.userId, user.id) })
      const treeIds = memberships.map((m) => m.treeId).filter((t) => !args.tree_id || t === args.tree_id)
      const rows = await people.findPeople(db, treeIds, args.query)
      return {
        people: rows.map((r) => ({ id: r.id, tree_id: r.treeId, name: r.name, nicknames: r.nicknames, birth_date: r.birthDate })),
      }
    },
  },
  {
    name: "get_tree",
    description: "Read a whole tree: every person, parent-child link and partnership.",
    input: z.object({ tree_id: id }),
    readOnly: true,
    run: async (user, args: { tree_id: string }) => {
      const { data } = await loadTree(user, args.tree_id, "viewer")
      return data
    },
  },
  {
    name: "get_tree_view",
    description:
      "Lay a tree out the way the app's canvas draws it, around a focus person: card positions, line paths (SVG path data) and kinship labels from the focus. For clients that draw the tree themselves, like the desktop app; get_tree is simpler for reading.",
    input: z.object({
      tree_id: id,
      focus_person_id: id.optional().describe("Who the tree centers on. Defaults to the tree's start person"),
      branch: z.string().optional().describe('"both" for the father\'s and mother\'s sides together, or the top person of one branch'),
      former_partners: z.boolean().optional().describe("Draw divorced partners beside the person. Defaults to true"),
    }),
    readOnly: true,
    run: async (user, args: { tree_id: string; focus_person_id?: string; branch?: string; former_partners?: boolean }) => {
      const { data } = await loadTree(user, args.tree_id, "viewer")
      return treeView(data, { focusId: args.focus_person_id, branch: args.branch, formerPartners: args.former_partners })
    },
  },
  {
    name: "get_person",
    description:
      "Read one person with their parents, partners, children and siblings. Each relative carries how they're related to this person, in English and Indonesian. Children and siblings come eldest first. Parents and children carry the link kind (biological, adopted, step), partners the marriage dates.",
    input: z.object({ tree_id: id, person_id: id }),
    readOnly: true,
    run: async (user, args: { tree_id: string; person_id: string }) => {
      const { data, index } = await loadTree(user, args.tree_id, "viewer")
      const me = data.people.find((p) => p.id === args.person_id)
      if (!me) throw new AppError("not_found")
      const kin = kinshipFrom(index, data.people, me.id)
      const byId = new Map(data.people.map((p) => [p.id, p]))
      const eldest = (ids: string[]) => eldestFirstIds(index, ids, byId)
      const relatives = (ids: string[]) =>
        ids.flatMap((rid) => {
          const p = byId.get(rid)
          const k = kin.get(rid)
          return p && k ? [{ id: p.id, name: p.name, nicknames: p.nicknames, relation: kinLabels(k, p.gender) }] : []
        })
      const marriages = index.partnersOf.get(me.id) ?? []
      const partners = relatives(partnerIds(index, me.id)).map((p) => {
        const m = marriages.find((x) => x.personAId === p.id || x.personBId === p.id)
        return { ...p, start_date: m?.startDate ?? null, end_date: m?.endDate ?? null, end_reason: m?.endReason ?? null }
      })
      return {
        person: me,
        parents: relatives(parentIds(index, me.id)).map((p) => ({
          ...p,
          kind: (index.parentsOf.get(me.id) ?? []).find((l) => l.parentId === p.id)?.kind ?? "biological",
        })),
        partners,
        children: relatives(childrenInOrder(index, childIds(index, me.id), byId)).map((c) => ({
          ...c,
          kind: (index.childrenOf.get(me.id) ?? []).find((l) => l.childId === c.id)?.kind ?? "biological",
        })),
        siblings: relatives(siblingIds(index, me.id, eldest)),
      }
    },
  },
  {
    name: "relationship_between",
    description:
      "How one person is related to another, the way an Indonesian family names it (Kakek, Sepupu, Besan), with the English word.",
    input: z.object({ tree_id: id, from_person_id: id, to_person_id: id }),
    readOnly: true,
    run: async (user, args: { tree_id: string; from_person_id: string; to_person_id: string }) => {
      const { data, index } = await loadTree(user, args.tree_id, "viewer")
      const to = data.people.find((p) => p.id === args.to_person_id)
      if (!to || !data.people.some((p) => p.id === args.from_person_id)) throw new AppError("not_found")
      const k = kinshipFrom(index, data.people, args.from_person_id).get(to.id)
      return k ? { kind: k, relation: kinLabels(k, to.gender) } : { kind: null, relation: null, note: "not connected" }
    },
  },
  {
    name: "add_person",
    description:
      "Add a person to a tree. Pass relation to link them at once, e.g. {type: 'child', person_id} makes the new person a child of person_id. Leave name out for someone known to exist whose name isn't known, like the other two of three children. Needs editor access.",
    input: personPatch.extend({
      tree_id: id,
      name: z.string().optional().describe("Full name. Leave it out or pass \"\" when it isn't known; the tree shows them as unknown."),
      relation: z
        .object({
          type: z.enum(["parent", "child", "partner"]),
          person_id: id,
          kind: z.enum(["biological", "adopted", "step"]).optional().describe("For parent or child. Defaults to biological"),
          end_reason: z.enum(["divorced", "widowed"]).optional().describe("For partner, when the marriage has ended"),
        })
        .optional(),
    }),
    readOnly: false,
    run: async (user, args: Patch & { tree_id: string; relation?: AddRelation }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const relation = args.relation && {
        type: args.relation.type,
        personId: args.relation.person_id,
        kind: args.relation.kind,
        endReason: args.relation.end_reason,
      }
      return people.createPerson(access, args.tree_id, toFields(args), relation)
    },
  },
  {
    name: "update_person",
    description: "Change a person's details. Only the fields you pass change. Needs editor access.",
    input: personPatch.extend({ tree_id: id, person_id: id }),
    readOnly: false,
    run: async (user, args: Patch & { tree_id: string; person_id: string }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const current = await people.requirePerson(access, args.tree_id, args.person_id)
      await people.updatePerson(access, args.tree_id, args.person_id, toFields(args, current as people.PersonFields))
      return { ok: true }
    },
  },
  {
    name: "set_children_order",
    description:
      "Put a person's children in order, eldest first. Pass every child's id; each gets birth order 1, 2, 3 and so on. Children of different marriages can be ordered together. Needs editor access.",
    input: z.object({ tree_id: id, person_id: id, child_ids: people.childOrder.describe("All of this person's children, eldest first") }),
    readOnly: false,
    run: async (user, args: { tree_id: string; person_id: string; child_ids: string[] }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      await people.setChildrenOrder(access, args.tree_id, args.person_id, args.child_ids)
      return { ok: true }
    },
  },
  {
    name: "link_parent",
    description: "Record that one person is a parent of another. Needs editor access.",
    input: z.object({ tree_id: id, parent_id: id, child_id: id, kind: z.enum(["biological", "adopted", "step"]).optional() }),
    readOnly: false,
    run: async (user, args: { tree_id: string; parent_id: string; child_id: string; kind?: "biological" | "adopted" | "step" }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      await people.addParentLink(access, args.tree_id, args.parent_id, args.child_id, args.kind ?? "biological")
      return { ok: true }
    },
  },
  {
    name: "update_parent_link",
    description:
      "Change how a parent is linked to a child: biological, adopted or step. Making it biological runs the same checks as link_parent. Needs editor access.",
    input: z.object({ tree_id: id, parent_id: id, child_id: id, kind: z.enum(["biological", "adopted", "step"]) }),
    readOnly: false,
    run: async (user, args: { tree_id: string; parent_id: string; child_id: string; kind: "biological" | "adopted" | "step" }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const link = await people.findParentLink(access, args.tree_id, args.parent_id, args.child_id)
      await people.updateParentLink(access, args.tree_id, link.id, args.kind)
      return { ok: true, kind: args.kind }
    },
  },
  {
    name: "unlink_parent",
    description:
      "Remove the link between a parent and a child, e.g. a child linked to the wrong father. Both people stay in the tree. Answers not_found when the two aren't linked. Needs editor access.",
    input: z.object({ tree_id: id, parent_id: id, child_id: id }),
    readOnly: false,
    destructive: true,
    run: async (user, args: { tree_id: string; parent_id: string; child_id: string }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const link = await people.findParentLink(access, args.tree_id, args.parent_id, args.child_id)
      await people.removeParentLink(access, args.tree_id, link.id)
      return { ok: true }
    },
  },
  {
    name: "move_child",
    description:
      "Move a child from one parent to another in one step, for a child linked to the wrong parent. The new link gets the same checks as link_parent, and a refused move changes nothing. kind defaults to the old link's. Needs editor access.",
    input: z.object({
      tree_id: id,
      child_id: id,
      from_parent_id: id,
      to_parent_id: id,
      kind: z.enum(["biological", "adopted", "step"]).optional(),
    }),
    readOnly: false,
    destructive: true,
    run: async (
      user,
      args: { tree_id: string; child_id: string; from_parent_id: string; to_parent_id: string; kind?: "biological" | "adopted" | "step" },
    ) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const moved = await people.moveChild(access, args.tree_id, args.child_id, args.from_parent_id, args.to_parent_id, args.kind)
      return { ok: true, kind: moved.kind }
    },
  },
  {
    name: "link_partners",
    description:
      "Record that two people are or were partners (married). A parent, grandparent, child or sibling can't be a partner; cousins can. Needs editor access.",
    input: z.object({
      tree_id: id,
      person_id: id,
      partner_id: id,
      start_date: optionalDate,
      end_date: optionalDate,
      end_reason: z.enum(["divorced", "widowed"]).optional(),
    }),
    readOnly: false,
    run: async (
      user,
      args: { tree_id: string; person_id: string; partner_id: string; start_date?: string; end_date?: string; end_reason?: "divorced" | "widowed" },
    ) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const fields = people.partnershipFields.parse({ startDate: args.start_date, endDate: args.end_date, endReason: args.end_reason })
      await people.addPartnership(access, args.tree_id, args.person_id, args.partner_id, fields)
      return { ok: true }
    },
  },
  {
    name: "unlink_partners",
    description:
      "Remove a partnership (marriage) recorded by mistake. Pass the two people in either order. Both people stay in the tree. To record a divorce, use update_partnership instead. Answers not_found when they aren't partners. Needs editor access.",
    input: z.object({ tree_id: id, person_id: id, partner_id: id }),
    readOnly: false,
    destructive: true,
    run: async (user, args: { tree_id: string; person_id: string; partner_id: string }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const found = await people.findPartnership(access, args.tree_id, args.person_id, args.partner_id)
      await people.removePartnership(access, args.tree_id, found.id)
      return { ok: true }
    },
  },
  {
    name: "update_partnership",
    description:
      "Change an existing partnership (marriage), e.g. mark it divorced or widowed. Pass the two people in either order. Only the fields you pass change; null clears one. Needs editor access.",
    input: z.object({
      tree_id: id,
      person_id: id,
      partner_id: id,
      start_date: nullableDate,
      end_date: nullableDate,
      end_reason: z.enum(["divorced", "widowed"]).nullable().optional().describe("null clears it"),
    }),
    readOnly: false,
    run: async (user, args: PartnershipPatch & { tree_id: string; person_id: string; partner_id: string }) => {
      const access = await treeAccessFor(user, args.tree_id, "editor")
      const current = await people.findPartnership(access, args.tree_id, args.person_id, args.partner_id)
      const fields = people.partnershipFields.parse({
        startDate: args.start_date !== undefined ? args.start_date : current.startDate,
        endDate: args.end_date !== undefined ? args.end_date : current.endDate,
        endReason: args.end_reason !== undefined ? args.end_reason : current.endReason,
      })
      await people.updatePartnership(access, args.tree_id, current.id, fields)
      return { ok: true, start_date: fields.startDate, end_date: fields.endDate, end_reason: fields.endReason }
    },
  },
]

type JsonRpcRequest = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> }

function result(id: JsonRpcRequest["id"], value: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result: value }
}

function rpcError(id: JsonRpcRequest["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } }
}

function errorText(error: unknown): string {
  if (error instanceof AppError) return error.message === error.code ? error.code : `${error.code}: ${error.message}`
  if (error instanceof z.ZodError) return `invalid arguments: ${error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`
  return "internal error"
}

export async function handleMcpMessage(user: SessionUser, message: JsonRpcRequest): Promise<object | null> {
  if (message.id === undefined) return null // a notification needs no answer
  switch (message.method) {
    case "initialize": {
      const asked = String(message.params?.protocolVersion ?? "")
      return result(message.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "pohonkeluarga", version: "0.0.0" },
        instructions:
          "Pohon Keluarga holds family trees. Start with list_trees, then find_people or get_tree. Person ids and tree ids come from those calls; never guess them. Dates are partial: a year, year-month or full date.",
      })
    }
    case "ping":
      return result(message.id, {})
    case "tools/list":
      return result(message.id, {
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: z.toJSONSchema(t.input, { io: "input" }),
          annotations: { readOnlyHint: t.readOnly, destructiveHint: t.destructive ?? false },
        })),
      })
    case "tools/call": {
      const name = String(message.params?.name ?? "")
      const tool = tools.find((t) => t.name === name)
      if (!tool) return rpcError(message.id, -32602, `unknown tool: ${name}`)
      try {
        const args = tool.input.parse(message.params?.arguments ?? {})
        const value = await tool.run(user, args as never)
        return result(message.id, {
          content: [{ type: "text", text: JSON.stringify(value) }],
          structuredContent: value,
        })
      } catch (error) {
        if (!(error instanceof AppError) && !(error instanceof z.ZodError)) console.error("mcp tool failed", name, error)
        return result(message.id, { content: [{ type: "text", text: errorText(error) }], isError: true })
      }
    }
    default:
      return rpcError(message.id, -32601, `method not found: ${message.method}`)
  }
}

export const toolNames = tools.map((t) => t.name)
