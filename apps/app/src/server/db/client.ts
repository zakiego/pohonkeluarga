import type { BatchItem } from "drizzle-orm/batch"
import type { LibSQLDatabase } from "drizzle-orm/libsql"
import type * as schema from "./schema"

export type Db = LibSQLDatabase<typeof schema>

let ready: Promise<Db> | undefined

// The first caller connects and applies pending migrations; everyone else
// waits on the same promise. A failed start is retried on the next call.
// WORKERS is set only by the Cloudflare build (vite.config.ts), so each build
// bundles just one of the two drivers.
export function getDb(): Promise<Db> {
  ready ??= (import.meta.env.WORKERS ? import("./workers") : import("./node"))
    .then((driver) => driver.open())
    .catch((error: unknown) => {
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
