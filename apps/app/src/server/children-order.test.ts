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

const state = vi.hoisted(() => ({ db: undefined as unknown, user: undefined as unknown }))

vi.mock("./auth", () => ({ requireUser: async () => state.user }))
vi.mock("./db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./db/client")>()),
  getDb: async () => state.db,
}))

const { requireTreeRole } = await import("./access")
const people = await import("./people")
const { handleMcpMessage } = await import("./mcp")

const migrationsDir = join(import.meta.dirname, "../../drizzle")
const editor = { id: "u1" } as SessionUser
const viewer = { id: "u2" } as SessionUser
let dir: string
let client: ReturnType<typeof createClient>

// What the setChildrenOrder server function runs: the access check, then the
// shared rule.
async function setOrder(user: SessionUser, personId: string, childIds: string[]) {
  state.user = user
  return people.setChildrenOrder(await requireTreeRole("t1", "editor"), "t1", personId, childIds)
}

async function orders() {
  const rows = await client.execute("select id, birth_order from person where tree_id = 't1' order by id")
  return Object.fromEntries(rows.rows.map((r) => [r.id, r.birth_order]))
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "pk-order-"))
  client = createClient({ url: `file:${join(dir, "test.db")}` })
  const db = drizzle(client, { schema }) as Db
  await migrate(db, { migrationsFolder: migrationsDir })
  state.db = db
  // Hasan has three children: two with Fatimah and one with Aminah. Umar is
  // someone else's child.
  await client.batch([
    "insert into user (id, name, email, email_verified) values ('u1', 'Editor', 'e@example.com', 0)",
    "insert into user (id, name, email, email_verified) values ('u2', 'Viewer', 'v@example.com', 0)",
    "insert into tree (id, name, created_by) values ('t1', 'Tree', 'u1')",
    "insert into tree_member (tree_id, user_id, role) values ('t1', 'u1', 'editor')",
    "insert into tree_member (tree_id, user_id, role) values ('t1', 'u2', 'viewer')",
    "insert into person (id, tree_id, name) values ('hasan', 't1', 'Hasan')",
    "insert into person (id, tree_id, name) values ('fatimah', 't1', 'Fatimah')",
    "insert into person (id, tree_id, name) values ('aminah', 't1', 'Aminah')",
    "insert into person (id, tree_id, name, birth_order) values ('c1', 't1', 'Ali', 1)",
    "insert into person (id, tree_id, name) values ('c2', 't1', 'Siti')",
    "insert into person (id, tree_id, name) values ('c3', 't1', 'Rina')",
    "insert into person (id, tree_id, name) values ('umar', 't1', 'Umar')",
    "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l1', 't1', 'hasan', 'c1', 'biological')",
    "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l2', 't1', 'hasan', 'c2', 'biological')",
    "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l3', 't1', 'hasan', 'c3', 'biological')",
    "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l4', 't1', 'fatimah', 'c1', 'biological')",
    "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l5', 't1', 'fatimah', 'c2', 'biological')",
    "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l6', 't1', 'aminah', 'c3', 'biological')",
    "insert into parent_child (id, tree_id, parent_id, child_id, kind) values ('l7', 't1', 'fatimah', 'umar', 'adopted')",
  ])
})

afterEach(() => {
  client.close()
  rmSync(dir, { recursive: true, force: true })
})

describe("setChildrenOrder", () => {
  it("saves birth order 1..n in the order given, across marriages", async () => {
    await setOrder(editor, "hasan", ["c3", "c1", "c2"])
    expect(await orders()).toMatchObject({ c3: 1, c1: 2, c2: 3, umar: null })
  })

  it("refuses a viewer and changes nothing", async () => {
    await expect(setOrder(viewer, "hasan", ["c3", "c1", "c2"])).rejects.toThrow("forbidden")
    expect(await orders()).toMatchObject({ c1: 1, c2: null, c3: null })
  })

  it("refuses a child of another person", async () => {
    await expect(setOrder(editor, "hasan", ["c1", "c2", "umar"])).rejects.toThrow("children_changed")
    expect(await orders()).toMatchObject({ c1: 1, c2: null, umar: null })
  })

  it("refuses a list that leaves a child out or repeats one", async () => {
    await expect(setOrder(editor, "hasan", ["c1", "c2"])).rejects.toThrow("children_changed")
    await expect(setOrder(editor, "hasan", ["c1", "c2", "c2"])).rejects.toThrow("children_changed")
    expect(await orders()).toMatchObject({ c1: 1, c2: null, c3: null })
  })

  it("answers not_found for a person outside the tree", async () => {
    await expect(setOrder(editor, "nobody", ["c1"])).rejects.toThrow("not_found")
  })
})

describe("set_children_order tool", () => {
  async function call(user: SessionUser, args: Record<string, unknown>) {
    const answer = (await handleMcpMessage(user, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "set_children_order", arguments: args },
    })) as { result: { isError?: boolean; content: { text: string }[] } }
    return answer.result
  }

  it("orders the children, and get_person lists them that way", async () => {
    const res = await call(editor, { tree_id: "t1", person_id: "hasan", child_ids: ["c2", "c3", "c1"] })
    expect(res.isError).toBeUndefined()
    expect(await orders()).toMatchObject({ c2: 1, c3: 2, c1: 3 })
    const read = (await handleMcpMessage(editor, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "get_person", arguments: { tree_id: "t1", person_id: "hasan" } },
    })) as { result: { structuredContent: { children: { id: string }[] } } }
    expect(read.result.structuredContent.children.map((c) => c.id)).toEqual(["c2", "c3", "c1"])
  })

  it("needs editor access", async () => {
    const res = await call(viewer, { tree_id: "t1", person_id: "hasan", child_ids: ["c2", "c3", "c1"] })
    expect(res).toMatchObject({ isError: true, content: [{ text: "forbidden" }] })
  })
})
