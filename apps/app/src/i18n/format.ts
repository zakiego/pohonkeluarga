import { en } from "./messages/en"
import { id, type Messages } from "./messages/id"

export const locales = ["id", "en"] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = "id"

export const catalogs: Record<Locale, Messages> = { id, en }

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value)
}

type Leaves<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>
}[keyof T & string]

export type MessageKey = Leaves<Messages>
export type Params = Record<string, string | number>

function lookup(messages: Messages, key: string): string {
  let node: unknown = messages
  for (const part of key.split(".")) node = (node as Record<string, unknown> | undefined)?.[part]
  return typeof node === "string" ? node : key
}

// A small subset of ICU message syntax: {name} and
// {count, plural, one {# thing} other {# things}}. Enough for this app, with
// no runtime dependency.
export function format(template: string, params: Params = {}, locale: Locale = defaultLocale): string {
  let out = ""
  let i = 0
  while (i < template.length) {
    const open = template.indexOf("{", i)
    if (open === -1) {
      out += template.slice(i)
      break
    }
    out += template.slice(i, open)
    const close = matchingBrace(template, open)
    const body = template.slice(open + 1, close)
    out += replace(body, params, locale)
    i = close + 1
  }
  return out
}

function matchingBrace(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++
    else if (text[i] === "}" && --depth === 0) return i
  }
  return text.length - 1
}

function replace(body: string, params: Params, locale: Locale): string {
  const [name, kind] = body.split(",", 2).map((s) => s.trim())
  const value = params[name!]
  if (kind !== "plural") return value === undefined ? `{${body}}` : String(value)
  const count = Number(value ?? 0)
  const rest = body.slice(body.indexOf(",", body.indexOf(",") + 1) + 1)
  const options = new Map<string, string>()
  const optionPattern = /\s*(=\d+|\w+)\s*\{/g
  let match: RegExpExecArray | null
  while ((match = optionPattern.exec(rest))) {
    const start = match.index + match[0].length - 1
    const end = matchingBrace(rest, start)
    options.set(match[1]!, rest.slice(start + 1, end))
    optionPattern.lastIndex = end + 1
  }
  const chosen =
    options.get(`=${count}`) ?? options.get(new Intl.PluralRules(locale).select(count)) ?? options.get("other") ?? ""
  return format(chosen.replaceAll("#", new Intl.NumberFormat(locale).format(count)), params, locale)
}

export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  return format(lookup(catalogs[locale], key), params, locale)
}
