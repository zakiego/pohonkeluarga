import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"
import { config } from "../config"
import * as schema from "./schema"

// Docker and local development: a libSQL file or server, with migrations read
// from the drizzle folder on disk.
export async function open() {
  const url = config.databaseUrl()
  if (url.startsWith("file:")) {
    mkdirSync(dirname(url.slice("file:".length)), { recursive: true })
  }
  const db = drizzle(createClient({ url, authToken: config.databaseAuthToken() }), { schema })
  await migrate(db, { migrationsFolder: config.migrationsDir() })
  return db
}
