import { readFileSync } from "node:fs"

// Every setting the server reads, in one place. README "Configuration" lists
// them for people running the app.

// A setting from the environment, or from the file named by <NAME>_FILE, so
// secrets can come in as Docker secrets instead of plain variables.
function read(name: string): string | undefined {
  const file = process.env[`${name}_FILE`]?.trim()
  if (file) return readFileSync(file, "utf8").trim() || undefined
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

function required(name: string, fallbackInDev?: string): string {
  const value = read(name)
  if (value) return value
  if (process.env.NODE_ENV !== "production" && fallbackInDev !== undefined) return fallbackInDev
  throw new Error(`${name} is not set. See "Configuration" in the README.`)
}

export const config = {
  // A libSQL URL: a local file in development, a libSQL server in production.
  databaseUrl: () => read("DATABASE_URL") ?? "file:./data/pohonkeluarga.db",
  databaseAuthToken: () => read("DATABASE_AUTH_TOKEN"),
  migrationsDir: () => read("MIGRATIONS_DIR") ?? "./drizzle",
  // The public origin, for auth callbacks and invite links.
  publicUrl: () => required("PUBLIC_URL", "http://localhost:4920"),
  authSecret: () => required("AUTH_SECRET", "dev-only-secret-change-me-dev-only-secret"),
  // "open": anyone can sign up. "invite": only emails with a pending invite.
  signup: (): "open" | "invite" => (read("SIGNUP") === "invite" ? "invite" : "open"),
}
