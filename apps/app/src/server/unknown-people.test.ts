import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TreeAccess } from "./access"
import type { Db } from "./db/client"
import * as schema from "./db/schema"
import { addUnknownRelatives, personFields, readTree } from "./people"

let dir: string
let access: TreeAccess

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "pk-unknown-"))
  const client = createClient({ url: `file:${join(dir, "test.db")}` })
  const db = drizzle(client, { schema }) as Db
  await migrate(db, { migrationsFolder: join(import.meta.dirname, "../../drizzle") })
  await client.batch([
    "insert into user (id, name, email, email_verified) values ('u1', 'U', 'u@example.com', 0)",
    "insert into tree (id, name, created_by) values ('t1', 'Tree', 'u1')",
    "insert into person (id, tree_id, name) values ('uncle', 't1', 'Paman Darto')",
    "insert into person (id, tree_id, name) values ('known', 't1', 'Sepupu Rina')",
    "insert into parent_child (id, tree_id, parent_id, child_id) values ('l1', 't1', 'uncle', 'known')",
  ])
  access = { db, user: { id: "u1" }, role: "editor" } as unknown as TreeAccess
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe("unknown people", () => {
  it("accepts a person with no name", () => {
    expect(personFields.parse({ gender: "unknown", deceased: false }).name).toBe("")
    expect(personFields.parse({ name: "   ", gender: "unknown", deceased: false }).name).toBe("")
  })

  it("adds the other two of three children with nothing known", async () => {
    const { ids } = await addUnknownRelatives(access, "t1", { type: "child", personId: "uncle" }, 2)
    expect(ids).toHaveLength(2)
    const tree = await readTree(access, "t1")
    const children = tree.links.filter((l) => l.parentId === "uncle").map((l) => l.childId)
    expect(children.sort()).toEqual(["known", ...ids].sort())
    for (const id of ids) {
      expect(tree.people.find((p) => p.id === id)).toMatchObject({ name: "", gender: "unknown", birthDate: null })
    }
  })

  it("adds one unknown partner or parent at a time", async () => {
    await expect(addUnknownRelatives(access, "t1", { type: "partner", personId: "uncle" }, 2)).rejects.toThrow("unknown_count")
    const { ids } = await addUnknownRelatives(access, "t1", { type: "partner", personId: "uncle" }, 1)
    expect(ids).toHaveLength(1)
  })

  it("keeps the two biological parent limit", async () => {
    await addUnknownRelatives(access, "t1", { type: "parent", personId: "known" }, 1)
    await expect(addUnknownRelatives(access, "t1", { type: "parent", personId: "known" }, 1)).rejects.toThrow("too_many_parents")
  })
})
