import type { MessageKey } from "@/i18n/format"
import { catalogs } from "@/i18n/format"

// Turns a server error into a message key. AppError sends a detail code (like
// "cycle") or its kind (like "not_found"); both are keys under "errors".
export function errorKey(error: unknown): MessageKey {
  const raw = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : ""
  const code = raw.trim()
  if (code && code in catalogs.en.errors) return `errors.${code}` as MessageKey
  return "errors.generic"
}
