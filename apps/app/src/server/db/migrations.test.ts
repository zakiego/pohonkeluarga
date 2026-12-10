import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { migrate as migrateFromFolder } from "drizzle-orm/libsql/migrator"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { bundledMigrations, migrate } from "./migrations"
import * as schema from "./schema"

const migrationsFolder = join(import.meta.dirname, "../../../drizzle")
let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pk-migrations-"))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function open(name: string) {
  const client = createClient({ url: `file:${join(dir, name)}` })
  return { client, db: drizzle(client, { schema }) }
}

async function bookkeeping(client: ReturnType<typeof createClient>) {
  const result = await client.execute("select hash, created_at from __drizzle_migrations order by created_at")
  return result.rows.map((r) => [r.hash, Number(r.created_at)])
}

async function tables(client: ReturnType<typeof createClient>) {
  const result = await client.execute("select name, sql from sqlite_master where type in ('table', 'index') order by name")
  // Whitespace aside: the bookkeeping table's DDL is indented differently.
  return result.rows.map((r) => [r.name, String(r.sql).replace(/\s+/g, " ")])
}

describe("bundled migrations", () => {
  it("builds the same schema and bookkeeping as the drizzle folder", async () => {
    const bundled = open("bundled.db")
    const folder = open("folder.db")
    await migrate(bundled.db, await bundledMigrations())
    await migrateFromFolder(folder.db, { migrationsFolder })
    expect(await tables(bundled.client)).toEqual(await tables(folder.client))
    expect(await bookkeeping(bundled.client)).toEqual(await bookkeeping(folder.client))
  })

  it("treats a database migrated from the folder as current, and the other way round", async () => {
    const a = open("a.db")
    await migrateFromFolder(a.db, { migrationsFolder })
    await migrate(a.db, await bundledMigrations())
    const b = open("b.db")
    await migrate(b.db, await bundledMigrations())
    await migrateFromFolder(b.db, { migrationsFolder })
    const count = (await bundledMigrations()).length
    expect(await bookkeeping(a.client)).toHaveLength(count)
    expect(await bookkeeping(b.client)).toHaveLength(count)
  })
})
