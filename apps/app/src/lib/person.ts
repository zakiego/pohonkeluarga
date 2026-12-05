import { parsePartialDate } from "./partial-date"

// What the screens need to show a person. Server rows and the demo family
// both fit it.
export type PersonView = {
  id: string
  name: string
  // Main nickname first. Empty when the family uses the full name.
  nicknames: string[]
  gender: "male" | "female" | "unknown"
  birthDate: string | null
  birthPlace: string | null
  deceased: boolean
  deathDate: string | null
  deathPlace: string | null
  notes: string | null
  photoKey: string | null
}

// The name the tree card shows: the main nickname, else the full name.
export function shortName(person: Pick<PersonView, "name" | "nicknames">): string {
  return person.nicknames[0] ?? person.name
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  const first = parts[0]?.[0] ?? ""
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : ""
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

export function birthYear(person: Pick<PersonView, "birthDate">): number {
  return parsePartialDate(person.birthDate)?.year ?? 9999
}
