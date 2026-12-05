import { parsePartialDate } from "./partial-date"

// What the screens need to show a person. Server rows and the demo family
// both fit it.
export type PersonView = {
  id: string
  name: string
  // Main nickname first. The tree card shows it under the full name.
  nicknames: string[]
  gender: "male" | "female" | "unknown"
  birthDate: string | null
  // 1 for the eldest of their siblings. Null when not known.
  birthOrder: number | null
  birthPlace: string | null
  deceased: boolean
  deathDate: string | null
  deathPlace: string | null
  notes: string | null
  photoKey: string | null
}

// Most unknown children added in one go.
export const maxUnknown = 20

type Naming = Pick<PersonView, "name" | "nicknames">

// What a person is called on screen: their full name, or their main nickname
// when the full name isn't known (families often know only what they call
// someone). Null when neither is known.
export function displayName(person: Naming): string | null {
  return person.name.trim() || person.nicknames[0]?.trim() || null
}

// Someone known to exist with no name and no nickname. Every screen shows a
// stand-in for them.
export function isUnnamed(person: Naming): boolean {
  return displayName(person) === null
}

// The nicknames shown next to the display name, leaving out the one already
// standing in for a missing full name.
export function extraNicknames(person: Naming): string[] {
  return person.name.trim() ? person.nicknames : person.nicknames.slice(1)
}

// Alphabetical by display name, with the nameless last.
export function compareNames(a: Naming, b: Naming): number {
  const x = displayName(a)
  const y = displayName(b)
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
  return x.localeCompare(y, undefined, { sensitivity: "base" })
}

// The nickname a tree card shows under the name: the main one, unless it
// only repeats words already in the name ("Budi" for "Budi Rahman"). With no
// full name the main nickname is the name, so the next one shows, if any.
export function cardNickname(person: Naming): string | null {
  const main = extraNicknames(person)[0]
  if (!main) return null
  if (!person.name.trim()) return main
  const words = new Set(person.name.toLocaleLowerCase().split(/[\s,]+/))
  return main.toLocaleLowerCase().split(/\s+/).every((word) => words.has(word)) ? null : main
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })
const firstGrapheme = (word: string) => segmenter.segment(word)[Symbol.iterator]().next().value?.segment ?? ""

// Two letters from the first and last word of the name itself. Degrees after
// a comma ("…, S.H., M.Kn.") and leading titles ending in a period ("Prof.",
// "Dr.", "H.") are skipped, and so are words with no letter, like an emoji.
// A trailing short form stays: "Budi S." is "BS". Letters are whole
// graphemes, so "Ñ" or "林" stay intact.
export function initials(name: string): string {
  const words = (name.split(",")[0] ?? "").trim().split(/\s+/).filter((word) => /\p{L}/u.test(word))
  let start = 0
  while (start < words.length - 1 && words[start]!.endsWith(".")) start++
  const parts = words.slice(start)
  if (parts.length === 0) return firstGrapheme(name.trim().replace(/^[^\p{L}\p{Extended_Pictographic}]+/u, ""))
  const letter = (word: string) => firstGrapheme(word.replace(/^[^\p{L}]+/u, ""))
  const first = letter(parts[0]!)
  const last = parts.length > 1 ? letter(parts[parts.length - 1]!) : ""
  return (first + last).toUpperCase()
}

// One soft hue per person, picked from their id, so a face is easy to find
// again across the tree. Lightness and chroma stay fixed for contrast.
const hues = [25, 60, 95, 145, 185, 220, 260, 300, 340]
export function personHue(id: string): number {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hues[hash % hues.length]!
}

// "1950", "1921–1989", "?–2001", or "" when nothing is known.
export function lifespan(person: Pick<PersonView, "birthDate" | "deathDate" | "deceased">): string {
  const born = parsePartialDate(person.birthDate)?.year
  if (person.deceased) return `${born ?? "?"}–${parsePartialDate(person.deathDate)?.year ?? "?"}`
  return born ? String(born) : ""
}

