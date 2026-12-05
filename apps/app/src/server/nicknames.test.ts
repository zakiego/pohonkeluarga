import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"
import { afterEach, describe, expect, it } from "vitest"
import type { Db } from "./db/client"
import * as schema from "./db/schema"
import { findPeople, personFields } from "./people"

const migrationsDir = join(import.meta.dirname, "../../drizzle")
type Journal = { entries: { tag: string }[] }
const journal = JSON.parse(readFileSync(join(migrationsDir, "meta/_journal.json"), "utf8")) as Journal

const cleanup: string[] = []
afterEach(() => {
  for (const dir of cleanup.splice(0)) rmSync(dir, { recursive: true, force: true })
})

// A fresh database file, migrated up to and including the migration `upTo`
// (every migration when it's left out).
async function freshDb(upTo?: string) {
  const dir = mkdtempSync(join(tmpdir(), "pk-test-"))
  cleanup.push(dir)
  let folder = migrationsDir
  if (upTo) {
    const end = journal.entries.findIndex((e) => e.tag === upTo)
    if (end < 0) throw new Error(`no migration ${upTo}`)
    folder = join(dir, "drizzle")
    mkdirSync(join(folder, "meta"), { recursive: true })
    const entries = journal.entries.slice(0, end + 1)
    for (const e of entries) copyFileSync(join(migrationsDir, `${e.tag}.sql`), join(folder, `${e.tag}.sql`))
    writeFileSync(join(folder, "meta/_journal.json"), JSON.stringify({ ...journal, entries }))
  }
  const client = createClient({ url: `file:${join(dir, "test.db")}` })
  const db = drizzle(client, { schema }) as Db
  await migrate(db, { migrationsFolder: folder })
  return { db, client }
}

async function seedTree(client: ReturnType<typeof createClient>, treeId = "t1") {
  await client.execute({ sql: "insert or ignore into user (id, name, email, email_verified) values ('u1', 'U', 'u@example.com', 0)", args: [] })
  await client.execute({ sql: "insert into tree (id, name, created_by) values (?, 'Tree', 'u1')", args: [treeId] })
}

describe("nickname migration", () => {
  it("moves every existing nickname into nicknames and drops the old column", async () => {
    const { db, client } = await freshDb("0001_api_tokens")
    await seedTree(client)
    const rows: [string, string, string | null][] = [
      ["p1", "Hasan Rahman", "Abah"],
      ["p2", "Fatimah", "  Umak  "],
      ["p3", "Rukayah", null],
      ["p4", "Junaidi", ""],
      ["p5", "Siti", 'Ni "Siti", Kecil'],
    ]
    for (const [id, name, nickname] of rows) {
      await client.execute({ sql: "insert into person (id, tree_id, name, nickname) values (?, 't1', ?, ?)", args: [id, name, nickname] })
    }

    await migrate(db, { migrationsFolder: migrationsDir })

    const after = await client.execute("select id, nicknames from person order by id")
    expect(after.rows.map((r) => [r.id, JSON.parse(String(r.nicknames))])).toEqual([
      ["p1", ["Abah"]],
      ["p2", ["Umak"]],
      ["p3", []],
      ["p4", []],
      ["p5", ['Ni "Siti", Kecil']],
    ])
    const columns = await client.execute("select name from pragma_table_info('person')")
    expect(columns.rows.map((r) => r.name)).not.toContain("nickname")
  })

  it("gives new people an empty list", async () => {
    const { client } = await freshDb()
    await seedTree(client)
    await client.execute("insert into person (id, tree_id, name) values ('p1', 't1', 'Budi')")
    const row = await client.execute("select nicknames from person")
    expect(JSON.parse(String(row.rows[0]!.nicknames))).toEqual([])
  })
})

describe("findPeople", () => {
  async function withPeople() {
    const { db, client } = await freshDb()
    await seedTree(client, "t1")
    await seedTree(client, "t2")
    await db.insert(schema.person).values([
      { id: "hasan", treeId: "t1", name: "Hasan Rahman", nicknames: ["Abah", "Kai Hasan"] },
      { id: "fatimah", treeId: "t1", name: "Fatimah", nicknames: ["Umak", "Nini"] },
      { id: "budi", treeId: "t1", name: "Budi Rahman", nicknames: [] },
      { id: "other", treeId: "t2", name: "Abdul", nicknames: ["Nini Tua"] },
      { id: "pct", treeId: "t1", name: "Siti", nicknames: ["100% Siti"] },
    ])
    return db
  }
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort()

  it("matches the name", async () => {
    const db = await withPeople()
    expect(ids(await findPeople(db, ["t1"], "rahman"))).toEqual(["budi", "hasan"])
  })

  it("matches any nickname, not only the first, ignoring case", async () => {
    const db = await withPeople()
    expect(ids(await findPeople(db, ["t1"], "abah"))).toEqual(["hasan"])
    expect(ids(await findPeople(db, ["t1"], "KAI"))).toEqual(["hasan"])
    expect(ids(await findPeople(db, ["t1"], "nini"))).toEqual(["fatimah"])
  })

  it("returns the whole nickname list", async () => {
    const db = await withPeople()
    const [hasan] = await findPeople(db, ["t1"], "kai")
    expect(hasan?.nicknames).toEqual(["Abah", "Kai Hasan"])
  })

  it("stays inside the given trees", async () => {
    const db = await withPeople()
    expect(ids(await findPeople(db, ["t1", "t2"], "nini"))).toEqual(["fatimah", "other"])
    expect(await findPeople(db, [], "nini")).toEqual([])
  })

  it("treats % and _ as plain text", async () => {
    const db = await withPeople()
    expect(ids(await findPeople(db, ["t1"], "100%"))).toEqual(["pct"])
    expect(await findPeople(db, ["t1"], "_")).toEqual([])
  })
})

describe("personFields nicknames", () => {
  const base = { name: "Hasan", gender: "male", deceased: false }

  it("trims, drops blanks and repeats, and keeps the order", () => {
    const parsed = personFields.parse({ ...base, nicknames: [" Abah ", "", "Kai", "abah", "  "] })
    expect(parsed.nicknames).toEqual(["Abah", "Kai"])
  })

  it("defaults to an empty list", () => {
    expect(personFields.parse(base).nicknames).toEqual([])
  })
})
