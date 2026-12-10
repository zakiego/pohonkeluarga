import { env } from "cloudflare:workers"
import { createClient } from "@libsql/client/web"
import { drizzle as drizzleD1 } from "drizzle-orm/d1"
import { drizzle as drizzleLibsql } from "drizzle-orm/libsql/web"
import { config } from "../config"
import type { Db } from "./client"
import { bundledMigrations, migrate } from "./migrations"
import * as schema from "./schema"

// Cloudflare Workers: a D1 database bound as DB, or else a remote libSQL server
// (Turso) at DATABASE_URL. Migrations come from the bundle.
export async function open(): Promise<Db> {
  const d1 = (env as Record<string, unknown>).DB
  // D1's drizzle API matches libSQL's for everything the app calls. Only the
  // raw result of db.run() differs, and nothing reads it.
  const db = d1
    ? (drizzleD1(d1 as never, { schema }) as unknown as Db)
    : drizzleLibsql(createClient({ url: remoteUrl(), authToken: config.databaseAuthToken() }), { schema })
  await migrate(db, await bundledMigrations())
  return db
}

function remoteUrl(): string {
  const url = config.databaseUrl()
  if (url.startsWith("file:")) {
    throw new Error("Workers can't use a database file. Bind a D1 database as DB, or set DATABASE_URL to a libSQL server.")
  }
  return url
}
