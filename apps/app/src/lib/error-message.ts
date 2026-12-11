import type { MessageKey } from "@/i18n/format"
import { catalogs } from "@/i18n/format"

// What a browser's fetch says when the request never got an answer (Chrome,
// Firefox, Safari), and what a proxy in front of a stopped server sends back
// instead of the app's reply: an HTML error page, or Cloudflare's
// "error code: 502" text.
const unreachable = [/^failed to fetch/i, /^networkerror/i, /^load failed/i, /^\s*<(!doctype|html)/i, /^error code: \d+/i]

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === "object" && error && "message" in error) return String((error as { message: unknown }).message)
  return ""
}

// Turns a server error into a message key. AppError sends a detail code (like
// "cycle") or its kind (like "not_found"); both are keys under "errors". A
// server that can't be reached reads as "unavailable", so the person knows to
// try again later rather than fix their input.
export function errorKey(error: unknown): MessageKey {
  const code = messageOf(error).trim()
  if (code && code in catalogs.en.errors) return `errors.${code}` as MessageKey
  if (unreachable.some((pattern) => pattern.test(code))) return "errors.unavailable"
  return "errors.generic"
}

export function isUnavailable(error: unknown): boolean {
  return errorKey(error) === "errors.unavailable"
}
