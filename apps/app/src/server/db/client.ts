import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { createClient } from "@libsql/client"
import type { BatchItem } from "drizzle-orm/batch"
import { drizzle } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"
import { config } from "../config"
import * as schema from "./schema"

function connect() {
  const url = config.databaseUrl()
  if (url.startsWith("file:")) {
    mkdirSync(dirname(url.slice("file:".length)), { recursive: true })
  }
  const client = createClient({ url, authToken: config.databaseAuthToken() })
  return drizzle(client, { schema })
}

export type Db = ReturnType<typeof connect>

let ready: Promise<Db> | undefined

// The first caller connects and applies pending migrations; everyone else
// waits on the same promise. A failed start is retried on the next call.
export function getDb(): Promise<Db> {
  ready ??= (async () => {
    const db = connect()
    await migrate(db, { migrationsFolder: config.migrationsDir() })
    return db
  })().catch((error: unknown) => {
    ready = undefined
    throw error
  })
  return ready
}

export type Write = BatchItem<"sqlite">

// Runs writes as one transaction. drizzle's batch wants a non-empty tuple.
export async function runBatch(db: Db, writes: Write[]): Promise<void> {
  if (writes.length === 0) return
  await db.batch(writes as [Write, ...Write[]])
}
