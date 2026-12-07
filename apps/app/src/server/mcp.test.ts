import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { SessionUser } from "./auth"
import type { Db } from "./db/client"
import * as schema from "./db/schema"

const state = vi.hoisted(() => ({ db: undefined as unknown }))

vi.mock("./auth", () => ({ requireUser: vi.fn() }))
vi.mock("./db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./db/client")>()),
  getDb: async () => state.db,
}))

const { handleMcpMessage, toolNames } = await import("./mcp")

const migrationsDir = join(import.meta.dirname, "../../drizzle")
const editor = { id: "u1" } as SessionUser
const viewer = { id: "u2" } as SessionUser
let dir: string
let client: ReturnType<typeof createClient>

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "pk-mcp-"))
  client = createClient({ url: `file:${join(dir, "test.db")}` })
  const db = drizzle(client, { schema }) as Db
  await migrate(db, { migrationsFolder: migrationsDir })
  state.db = db
  await client.batch([
    "insert into user (id, name, email, email_verified) values ('u1', 'Editor', 'e@example.com', 0)",
    "insert into user (id, name, email, email_verified) values ('u2', 'Viewer', 'v@example.com', 0)",
    "insert into tree (id, name, created_by) values ('t1', 'Tree', 'u1')",
    "insert into tree_member (tree_id, user_id, role) values ('t1', 'u1', 'editor')",
    "insert into tree_member (tree_id, user_id, role) values ('t1', 'u2', 'viewer')",
    "insert into person (id, tree_id, name) values ('a', 't1', 'Hasan')",
    "insert into person (id, tree_id, name) values ('b', 't1', 'Fatimah')",
    "insert into person (id, tree_id, name) values ('c', 't1', 'Rukayah')",
    "insert into partnership (id, tree_id, person_a_id, person_b_id, start_date) values ('m1', 't1', 'a', 'b', '1970')",
  ])
})

afterEach(() => {
  client.close()
  rmSync(dir, { recursive: true, force: true })
})

type CallResult = { isError?: boolean; structuredContent?: Record<string, unknown>; content: { text: string }[] }

async function call(user: SessionUser, name: string, args: Record<string, unknown>) {
  const answer = (await handleMcpMessage(user, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })) as {
    result: CallResult
  }
  return answer.result
}

async function marriage() {
  const row = await client.execute("select start_date, end_date, end_reason from partnership where id = 'm1'")
  return row.rows[0]
}

describe("update_partnership", () => {
  it("is listed", () => {
    expect(toolNames).toContain("update_partnership")
  })

  it("changes only the fields passed", async () => {
    const res = await call(editor, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "b", end_date: "2001", end_reason: "widowed" })
    expect(res.isError).toBeUndefined()
    expect(await marriage()).toMatchObject({ start_date: "1970", end_date: "2001", end_reason: "widowed" })
  })

  it("finds the pair in either order", async () => {
    const res = await call(editor, "update_partnership", { tree_id: "t1", person_id: "b", partner_id: "a", end_reason: "divorced" })
    expect(res.isError).toBeUndefined()
    expect(await marriage()).toMatchObject({ start_date: "1970", end_reason: "divorced" })
  })

  it("clears a field passed as null", async () => {
    await call(editor, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "b", end_date: "2001", end_reason: "divorced" })
    const res = await call(editor, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "b", end_date: null, end_reason: null })
    expect(res.isError).toBeUndefined()
    expect(await marriage()).toMatchObject({ start_date: "1970", end_date: null, end_reason: null })
  })

  it("answers not_found when the pair isn't linked", async () => {
    const res = await call(editor, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "c", end_reason: "divorced" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "not_found" }] })
  })

  it("rejects a bad date", async () => {
    const res = await call(editor, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "b", end_date: "soon" })
    expect(res.isError).toBe(true)
    expect(await marriage()).toMatchObject({ end_date: null })
  })

  it("needs editor access", async () => {
    const res = await call(viewer, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "b", end_reason: "divorced" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "forbidden" }] })
    expect(await marriage()).toMatchObject({ end_reason: null })
  })
})

describe("get_person", () => {
  it("shows each partner's marriage dates and end reason", async () => {
    await call(editor, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "b", end_date: "2001", end_reason: "widowed" })
    const res = await call(viewer, "get_person", { tree_id: "t1", person_id: "a" })
    expect(res.structuredContent?.partners).toEqual([
      expect.objectContaining({ id: "b", start_date: "1970", end_date: "2001", end_reason: "widowed" }),
    ])
  })

  it("gives each relative their nicknames, so one known only by nickname isn't blank", async () => {
    const added = await call(editor, "add_person", { tree_id: "t1", nicknames: ["Halim"], relation: { type: "child", person_id: "a" } })
    expect(added.isError).toBeUndefined()
    const res = await call(viewer, "get_person", { tree_id: "t1", person_id: "a" })
    expect(res.structuredContent?.children).toEqual([expect.objectContaining({ name: "", nicknames: ["Halim"] })])
  })
})

describe("birth_order", () => {
  async function order(id: string) {
    const row = await client.execute({ sql: "select birth_order from person where id = ?", args: [id] })
    return row.rows[0]?.birth_order
  }

  it("is set by add_person, changed and cleared by update_person", async () => {
    const added = await call(editor, "add_person", { tree_id: "t1", name: "Rina", birth_order: 7 })
    const id = (added.structuredContent as { id: string }).id
    expect(await order(id)).toBe(7)
    await call(editor, "update_person", { tree_id: "t1", person_id: id, birth_order: 4 })
    expect(await order(id)).toBe(4)
    await call(editor, "update_person", { tree_id: "t1", person_id: id, name: "Acil Rina" })
    expect(await order(id)).toBe(4)
    await call(editor, "update_person", { tree_id: "t1", person_id: id, birth_order: null })
    expect(await order(id)).toBeNull()
  })

  it("rejects zero", async () => {
    const res = await call(editor, "update_person", { tree_id: "t1", person_id: "c", birth_order: 0 })
    expect(res.isError).toBe(true)
  })

  it("puts children and siblings eldest first in get_person", async () => {
    await client.batch([
      "insert into person (id, tree_id, name, birth_order) values ('k3', 't1', 'Third', 3)",
      "insert into person (id, tree_id, name, birth_order) values ('k1', 't1', 'First', 1)",
      "insert into person (id, tree_id, name, birth_order) values ('k2', 't1', 'Second', 2)",
      ...["k3", "k1", "k2"].map((k, i) => `insert into parent_child (id, tree_id, parent_id, child_id) values ('l${i}', 't1', 'a', '${k}')`),
    ])
    const parent = await call(viewer, "get_person", { tree_id: "t1", person_id: "a" })
    expect((parent.structuredContent?.children as { id: string }[]).map((c) => c.id)).toEqual(["k1", "k2", "k3"])
    const middle = await call(viewer, "get_person", { tree_id: "t1", person_id: "k2" })
    expect((middle.structuredContent?.siblings as { id: string; relation: { en: string } }[]).map((s) => [s.id, s.relation.en])).toEqual([
      ["k1", "Older sibling"],
      ["k3", "Younger sibling"],
    ])
  })
})

describe("real-family rules", () => {
  async function kindOf(parent: string, child: string) {
    const row = await client.execute({ sql: "select kind from parent_child where parent_id = ? and child_id = ?", args: [parent, child] })
    return row.rows[0]?.kind
  }

  it("adds a child as adopted", async () => {
    const res = await call(editor, "add_person", { tree_id: "t1", name: "Rafi", relation: { type: "child", person_id: "a", kind: "adopted" } })
    expect(res.isError).toBeUndefined()
    const id = (res.structuredContent as { id: string }).id
    expect(await kindOf("a", id)).toBe("adopted")
  })

  it("adds a child with no name", async () => {
    const res = await call(editor, "add_person", { tree_id: "t1", relation: { type: "child", person_id: "a" } })
    expect(res.isError).toBeUndefined()
    const id = (res.structuredContent as { id: string }).id
    const row = await client.execute({ sql: "select name, gender from person where id = ?", args: [id] })
    expect(row.rows[0]).toMatchObject({ name: "", gender: "unknown" })
    expect(await kindOf("a", id)).toBe("biological")
  })

  it("changes a link's kind with update_parent_link", async () => {
    await call(editor, "link_parent", { tree_id: "t1", parent_id: "a", child_id: "c" })
    const res = await call(editor, "update_parent_link", { tree_id: "t1", parent_id: "a", child_id: "c", kind: "step" })
    expect(res.isError).toBeUndefined()
    expect(await kindOf("a", "c")).toBe("step")
  })

  it("won't make a link biological past two biological parents", async () => {
    await client.batch([
      "insert into person (id, tree_id, name) values ('k', 't1', 'Kid')",
      "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('x1', 't1', 'a', 'k', 'biological')",
      "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('x2', 't1', 'b', 'k', 'biological')",
      "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('x3', 't1', 'c', 'k', 'adopted')",
    ])
    const res = await call(editor, "update_parent_link", { tree_id: "t1", parent_id: "c", child_id: "k", kind: "biological" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: too_many_parents" }] })
  })

  it("won't record a parent as a partner", async () => {
    await call(editor, "link_parent", { tree_id: "t1", parent_id: "a", child_id: "c" })
    const res = await call(editor, "link_partners", { tree_id: "t1", person_id: "a", partner_id: "c" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: partner_ancestor" }] })
  })

  it("won't link a spouse as a parent after the marriage", async () => {
    const res = await call(editor, "link_parent", { tree_id: "t1", parent_id: "a", child_id: "b" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: partner_ancestor" }] })
  })

  it("won't give two spouses the same biological parent", async () => {
    await call(editor, "link_parent", { tree_id: "t1", parent_id: "c", child_id: "a" })
    const res = await call(editor, "link_parent", { tree_id: "t1", parent_id: "c", child_id: "b" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: partner_sibling" }] })
    const adopted = await call(editor, "link_parent", { tree_id: "t1", parent_id: "c", child_id: "b", kind: "adopted" })
    expect(adopted.isError).toBeUndefined()
    const biological = await call(editor, "update_parent_link", { tree_id: "t1", parent_id: "c", child_id: "b", kind: "biological" })
    expect(biological).toMatchObject({ isError: true, content: [{ text: "invalid: partner_sibling" }] })
  })

  it("won't end a marriage before it started", async () => {
    const res = await call(editor, "update_partnership", { tree_id: "t1", person_id: "a", partner_id: "b", end_date: "1960", end_reason: "divorced" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: end_before_start" }] })
  })

  it("won't make a biological parent younger than the child", async () => {
    await client.execute("update person set birth_date = '1990' where id = 'c'")
    await client.execute("update person set birth_date = '1950' where id = 'a'")
    await call(editor, "link_parent", { tree_id: "t1", parent_id: "a", child_id: "c" })
    const res = await call(editor, "update_person", { tree_id: "t1", person_id: "a", birth_date: "1995" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: parent_younger" }] })
  })

  it("won't record a death before the birth", async () => {
    const res = await call(editor, "add_person", { tree_id: "t1", name: "Wrong", birth_date: "1950", deceased: true, death_date: "1940" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: death_before_birth" }] })
  })

  it("lists each parent's link kind in get_person", async () => {
    await call(editor, "link_parent", { tree_id: "t1", parent_id: "a", child_id: "c", kind: "adopted" })
    const res = await call(viewer, "get_person", { tree_id: "t1", person_id: "c" })
    expect(res.structuredContent?.parents).toEqual([expect.objectContaining({ id: "a", kind: "adopted" })])
  })
})

describe("get_tree_view", () => {
  it("lays the tree out around the focus with kinship labels", async () => {
    await client.execute("insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l1', 't1', 'a', 'c', 'biological')")
    const res = await call(viewer, "get_tree_view", { tree_id: "t1", focus_person_id: "c" })
    expect(res.isError).toBeUndefined()
    const view = res.structuredContent as {
      focus_id: string
      cards: { id: string; name: string; initials: string; relation: { en: string } | null; x: number; y: number }[]
      lines: { d: string; kind: string }[]
      knots: unknown[]
    }
    expect(view.focus_id).toBe("c")
    expect(view.cards.map((c) => c.id).sort()).toEqual(["a", "b", "c"])
    const hasan = view.cards.find((c) => c.id === "a")!
    expect(hasan.initials).toBe("H")
    expect(hasan.relation?.en).toBeTruthy()
    expect(view.cards.find((c) => c.id === "c")!.relation).toBeNull()
    expect(view.cards.find((c) => c.id === "c")!.y).toBeGreaterThan(hasan.y)
    expect(view.lines.some((l) => l.kind === "biological" && l.d.startsWith("M"))).toBe(true)
    expect(view.knots).toHaveLength(1)
  })

  it("is empty for a tree with nobody in it", async () => {
    await client.execute("insert into tree (id, name, created_by) values ('t2', 'Empty', 'u1')")
    await client.execute("insert into tree_member (tree_id, user_id, role) values ('t2', 'u1', 'owner')")
    const res = await call(editor, "get_tree_view", { tree_id: "t2" })
    expect(res.structuredContent).toMatchObject({ focus_id: null, cards: [] })
  })

  it("needs access to the tree", async () => {
    const res = await call({ id: "nobody" } as SessionUser, "get_tree_view", { tree_id: "t1" })
    expect(res.isError).toBe(true)
  })
})

describe("unlinking", () => {
  async function parentsOf(child: string) {
    const rows = await client.execute({ sql: "select parent_id, kind from parent_child where child_id = ? order by parent_id", args: [child] })
    return rows.rows.map((r) => [r.parent_id, r.kind])
  }

  async function partnershipCount() {
    const row = await client.execute("select count(*) as n from partnership")
    return row.rows[0]?.n
  }

  async function personCount() {
    const row = await client.execute("select count(*) as n from person")
    return row.rows[0]?.n
  }

  beforeEach(async () => {
    await client.batch([
      "insert into person (id, tree_id, name) values ('d', 't1', 'Darman')",
      "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('p1', 't1', 'a', 'c', 'biological')",
    ])
  })

  it("marks only the unlink tools as destructive in tools/list", async () => {
    const answer = (await handleMcpMessage(editor, { jsonrpc: "2.0", id: 1, method: "tools/list" })) as {
      result: { tools: { name: string; annotations: { destructiveHint: boolean } }[] }
    }
    const destructive = answer.result.tools.filter((t) => t.annotations.destructiveHint).map((t) => t.name)
    expect(destructive.sort()).toEqual(["move_child", "unlink_parent", "unlink_partners"])
  })

  it("unlink_parent removes the link and keeps both people", async () => {
    const res = await call(editor, "unlink_parent", { tree_id: "t1", parent_id: "a", child_id: "c" })
    expect(res.isError).toBeUndefined()
    expect(await parentsOf("c")).toEqual([])
    expect(await personCount()).toBe(4)
  })

  it("unlink_parent answers not_found for a pair that isn't linked", async () => {
    const res = await call(editor, "unlink_parent", { tree_id: "t1", parent_id: "c", child_id: "a" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "not_found" }] })
    expect(await parentsOf("c")).toEqual([["a", "biological"]])
  })

  it("unlink_parent needs editor access", async () => {
    const res = await call(viewer, "unlink_parent", { tree_id: "t1", parent_id: "a", child_id: "c" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "forbidden" }] })
    expect(await parentsOf("c")).toEqual([["a", "biological"]])
  })

  it("unlink_partners removes the partnership with the two in either order", async () => {
    const res = await call(editor, "unlink_partners", { tree_id: "t1", person_id: "b", partner_id: "a" })
    expect(res.isError).toBeUndefined()
    expect(await partnershipCount()).toBe(0)
    expect(await personCount()).toBe(4)
  })

  it("unlink_partners answers not_found when they aren't partners", async () => {
    const res = await call(editor, "unlink_partners", { tree_id: "t1", person_id: "a", partner_id: "c" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "not_found" }] })
    expect(await partnershipCount()).toBe(1)
  })

  it("unlink_partners needs editor access", async () => {
    const res = await call(viewer, "unlink_partners", { tree_id: "t1", person_id: "a", partner_id: "b" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "forbidden" }] })
    expect(await partnershipCount()).toBe(1)
  })

  it("move_child swaps the wrong father for the right one, keeping the link kind", async () => {
    await client.execute("update parent_child set kind = 'adopted' where id = 'p1'")
    const res = await call(editor, "move_child", { tree_id: "t1", child_id: "c", from_parent_id: "a", to_parent_id: "d" })
    expect(res).toMatchObject({ structuredContent: { ok: true, kind: "adopted" } })
    expect(await parentsOf("c")).toEqual([["d", "adopted"]])
  })

  it("move_child works when the child already has two biological parents", async () => {
    await client.execute("insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('p2', 't1', 'b', 'c', 'biological')")
    const linked = await call(editor, "link_parent", { tree_id: "t1", parent_id: "d", child_id: "c" })
    expect(linked).toMatchObject({ isError: true, content: [{ text: "invalid: too_many_parents" }] })
    const res = await call(editor, "move_child", { tree_id: "t1", child_id: "c", from_parent_id: "a", to_parent_id: "d" })
    expect(res.isError).toBeUndefined()
    expect(await parentsOf("c")).toEqual([
      ["b", "biological"],
      ["d", "biological"],
    ])
  })

  it("move_child changes nothing when the new link is invalid", async () => {
    await client.execute("update person set birth_date = '1990' where id = 'c'")
    await client.execute("update person set birth_date = '1995' where id = 'd'")
    const res = await call(editor, "move_child", { tree_id: "t1", child_id: "c", from_parent_id: "a", to_parent_id: "d" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: parent_younger" }] })
    expect(await parentsOf("c")).toEqual([["a", "biological"]])
  })

  it("move_child refuses a cycle and leaves the old link", async () => {
    await client.execute("insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('p3', 't1', 'c', 'd', 'biological')")
    const res = await call(editor, "move_child", { tree_id: "t1", child_id: "c", from_parent_id: "a", to_parent_id: "d" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "invalid: cycle" }] })
    expect(await parentsOf("c")).toEqual([["a", "biological"]])
  })

  it("move_child answers not_found when the child isn't linked to from_parent_id", async () => {
    const res = await call(editor, "move_child", { tree_id: "t1", child_id: "c", from_parent_id: "b", to_parent_id: "d" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "not_found" }] })
  })

  it("move_child needs editor access", async () => {
    const res = await call(viewer, "move_child", { tree_id: "t1", child_id: "c", from_parent_id: "a", to_parent_id: "d" })
    expect(res).toMatchObject({ isError: true, content: [{ text: "forbidden" }] })
    expect(await parentsOf("c")).toEqual([["a", "biological"]])
  })
})
