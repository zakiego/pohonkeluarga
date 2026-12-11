import { isNotFound, isRedirect } from "@tanstack/react-router"
import { catalogs } from "@/i18n/format"
import { AppError } from "./access"

// Signs that the database or the network under it is down or too slow,
// rather than a bug: Node's socket errors, undici's timeouts, libSQL failing
// to open its file or server, SQLite busy or out of disk, and D1's own errors.
const outageSigns =
  /fetch failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EPIPE|UND_ERR|timed? ?out|ConnectionFailed|unable to open|SQLITE_(BUSY|CANTOPEN|IOERR|FULL|LOCKED)|database is locked|D1_ERROR|Network connection lost|overloaded/i

function* chain(error: unknown): Generator<unknown> {
  const seen = new Set<unknown>()
  for (let link = error; link && !seen.has(link); link = (link as { cause?: unknown }).cause) {
    seen.add(link)
    yield link
  }
}

// True when the error, or any error that caused it, looks like the database
// or network being unreachable.
export function isOutage(error: unknown): boolean {
  for (const link of chain(error)) {
    if (typeof link !== "object" && typeof link !== "string") continue
    const { name, code, message } = typeof link === "string" ? { name: "", code: "", message: link } : (link as Record<string, unknown>)
    if ([name, code, message].some((part) => typeof part === "string" && outageSigns.test(part))) return true
  }
  return false
}

// Errors the client already knows how to show: redirects, not found, an
// AppError, a thrown Response (like 401), or a message that is a key under
// "errors" (Better Auth's APIError carries those).
function isExpected(error: unknown): boolean {
  if (error instanceof Response || error instanceof AppError) return true
  if (isRedirect(error) || isNotFound(error)) return true
  return error instanceof Error && error.message in catalogs.en.errors
}

// What a failed server function sends to the browser. Anything unexpected is
// logged here with its full cause and replaced by a code, so a database error
// never shows its SQL, file paths or hostnames to a visitor.
export function publicError(error: unknown, where: string): unknown {
  if (isExpected(error)) return error
  console.error(`[server] ${where} failed:`, error)
  return new Error(isOutage(error) ? "unavailable" : "generic")
}
