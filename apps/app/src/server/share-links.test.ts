import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createClient } from "@libsql/client"
import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TreeAccess } from "./access"
import type { Db } from "./db/client"
import * as schema from "./db/schema"
import { createShareLink, expiryFor, listShareLinks, readSharedTree, revokeShareLink } from "./share-links"

let dir: string
let db: Db
let access: TreeAccess

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "pk-share-"))
  const client = createClient({ url: `file:${join(dir, "test.db")}` })
  db = drizzle(client, { schema }) as Db
  await migrate(db, { migrationsFolder: join(import.meta.dirname, "../../drizzle") })
  await client.batch([
    "insert into user (id, name, email, email_verified) values ('u1', 'U', 'u@example.com', 0)",
    "insert into tree (id, name, created_by) values ('t1', 'Keluarga Rahman', 'u1')",
    "insert into tree (id, name, created_by) values ('t2', 'Other', 'u1')",
    "insert into person (id, tree_id, name) values ('p1', 't1', 'Siti')",
  ])
  access = { db, user: { id: "u1" }, role: "owner" } as unknown as TreeAccess
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe("share links", () => {
  it("opens the tree read-only without the tree id", async () => {
    const { token } = await createShareLink(access, "t1", "never")
    const shared = await readSharedTree(db, token)
    expect(shared?.role).toBe("viewer")
    expect(shared?.tree).toEqual({ name: "Keluarga Rahman", rootPersonId: null })
    expect(shared?.people.map((p) => p.id)).toEqual(["p1"])
    expect(shared?.expiresAt).toBeNull()
  })

  it("stores only the hash of the token", async () => {
    const { token } = await createShareLink(access, "t1", "7")
    const rows = await db.query.treeShareLink.findMany()
    expect(rows).toHaveLength(1)
    expect(rows[0]!.tokenHash).not.toBe(token)
  })

  it("stops working once it expires", async () => {
    const created = new Date("2026-01-01T00:00:00Z")
    const { token, expiresAt } = await createShareLink(access, "t1", "1", created)
    expect(expiresAt).toEqual(expiryFor("1", created))
    expect(await readSharedTree(db, token, new Date("2026-01-01T23:59:00Z"))).not.toBeNull()
    expect(await readSharedTree(db, token, new Date("2026-01-02T00:00:00Z"))).toBeNull()
  })

  it("stops working once revoked", async () => {
    const { token } = await createShareLink(access, "t1", "never")
    const [link] = await listShareLinks(db, "t1")
    // Another tree's id doesn't revoke it.
    await revokeShareLink(db, "t2", link!.id)
    expect(await readSharedTree(db, token)).not.toBeNull()
    await revokeShareLink(db, "t1", link!.id)
    expect(await readSharedTree(db, token)).toBeNull()
  })

  it("rejects an unknown token", async () => {
    expect(await readSharedTree(db, "not-a-real-token")).toBeNull()
  })

  it("goes when the tree is deleted", async () => {
    await createShareLink(access, "t1", "never")
    await db.delete(schema.tree).where(eq(schema.tree.id, "t1"))
    expect(await listShareLinks(db, "t1")).toEqual([])
  })
})
