import { sql } from "drizzle-orm"
import type { Db } from "./client"
import journal from "../../../drizzle/meta/_journal.json"

// The drizzle folder, bundled into the server at build time. Cloudflare Workers
// have no disk to read it from.
const files = import.meta.glob<string>("../../../drizzle/*.sql", { query: "?raw", import: "default", eager: true })

export type Migration = { sql: string[]; hash: string; folderMillis: number }

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

// Reads the bundled files the way drizzle's readMigrationFiles reads the folder,
// with the same hash, so a database migrated by one path is current for the other.
export async function bundledMigrations(): Promise<Migration[]> {
  return Promise.all(
    journal.entries.map(async (entry) => {
      const query = files[`../../../drizzle/${entry.tag}.sql`]
      if (query === undefined) throw new Error(`Migration ${entry.tag}.sql is missing from the bundle`)
      return { sql: query.split("--> statement-breakpoint"), hash: await sha256(query), folderMillis: entry.when }
    }),
  )
}

// drizzle's libSQL and D1 migrators, minus the file reading: pending migrations
// and their bookkeeping rows run as one batch, which both drivers support.
export async function migrate(db: Db, migrations: Migration[]): Promise<void> {
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at numeric
    )
  `)
  const [last] = await db.values<[number, string, number]>(
    sql`SELECT id, hash, created_at FROM "__drizzle_migrations" ORDER BY created_at DESC LIMIT 1`,
  )
  const writes = migrations
    .filter((m) => !last || Number(last[2]) < m.folderMillis)
    .flatMap((m) => [
      ...m.sql.map((statement) => db.run(sql.raw(statement))),
      // Inlined, not bound: D1's batch can't bind parameters of a raw query.
      // Both values are ours (a hex hash and a timestamp), as in drizzle's D1 migrator.
      db.run(sql.raw(`INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES ('${m.hash}', ${Number(m.folderMillis)})`)),
    ])
  if (writes.length === 0) return
  await db.batch(writes as [(typeof writes)[number], ...typeof writes])
}
