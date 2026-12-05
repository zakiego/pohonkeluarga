import { childIds, parentIds, partnerIds, type FamilyIndex } from "./family"
import { parsePartialDate } from "./partial-date"

// How each person is related to the one the tree is centered on, named the
// way an Indonesian family says it: Kakek, Om, Sepupu, Besan. The kind is a
// key under "kin" in the i18n messages, with a gender suffix added by
// kinshipKey.

export type Kin =
  | "self"
  | "parent"
  | "grandparent"
  | "great_grandparent"
  | "ancestor"
  | "child"
  | "grandchild"
  | "great_grandchild"
  | "descendant"
  | "older_sibling"
  | "younger_sibling"
  | "sibling"
  | "uncle_aunt"
  | "great_uncle_aunt"
  | "nephew_niece"
  | "cousin"
  | "partner"
  | "former_partner"
  | "child_in_law"
  | "parent_in_law"
  | "sibling_in_law"
  | "step_parent"
  | "step_child"
  | "co_parent_in_law"
  | "relative"

type Step = "u" | "d" | "p"

export type KinPerson = { id: string; gender: string; birthDate: string | null; birthOrder?: number | null }

// Breadth-first from the focus, so every person gets their shortest path.
// Blood steps (up, down) are tried before partner steps at each level, so a
// parent is found as a parent before they show up as a parent's partner.
function shortestPaths(index: FamilyIndex, focusId: string): Map<string, Step[]> {
  const paths = new Map<string, Step[]>([[focusId, []]])
  let frontier = [focusId]
  while (frontier.length) {
    const next: string[] = []
    for (const id of frontier) {
      const path = paths.get(id)!
      const moves: [Step, string[]][] = [
        ["u", parentIds(index, id)],
        ["d", childIds(index, id)],
        ["p", partnerIds(index, id)],
      ]
      for (const [step, ids] of moves) {
        for (const other of ids) {
          if (paths.has(other)) continue
          paths.set(other, [...path, step])
          next.push(other)
        }
      }
    }
    frontier = next
  }
  return paths
}

// Below zero when a is older. A birth order set on both wins over dates, the
// same way compareBirth sorts siblings.
function compareAge(a: KinPerson, b: KinPerson): number | null {
  if (a.birthOrder && b.birthOrder && a.birthOrder !== b.birthOrder) return a.birthOrder - b.birthOrder
  const da = parsePartialDate(a.birthDate)
  const db = parsePartialDate(b.birthDate)
  if (!da || !db) return null
  const ka = da.year * 10000 + (da.month ?? 0) * 100 + (da.day ?? 0)
  const kb = db.year * 10000 + (db.month ?? 0) * 100 + (db.day ?? 0)
  if (!da.month || !db.month) return da.year === db.year ? null : da.year - db.year
  return ka - kb
}

function classify(path: Step[], person: KinPerson, focus: KinPerson, partnershipEnded: boolean): Kin {
  const p = path.join("")
  if (p === "") return "self"
  if (/^u+$/.test(p)) return (["parent", "grandparent", "great_grandparent"] as const)[p.length - 1] ?? "ancestor"
  if (/^d+$/.test(p)) return (["child", "grandchild", "great_grandchild"] as const)[p.length - 1] ?? "descendant"
  switch (p) {
    case "ud": {
      const age = compareAge(person, focus)
      return age === null ? "sibling" : age < 0 ? "older_sibling" : "younger_sibling"
    }
    // A partner's uncle and nephew are called Om and Keponakan too.
    case "uud":
    case "uudp":
    case "puud":
      return "uncle_aunt"
    case "uuud":
      return "great_uncle_aunt"
    case "udd":
    case "pudd":
      return "nephew_niece"
    case "uudd":
      return "cousin"
    case "p":
      return partnershipEnded ? "former_partner" : "partner"
    case "dp":
      return "child_in_law"
    case "pu":
      return "parent_in_law"
    case "pud":
    case "udp":
      return "sibling_in_law"
    case "up":
      return "step_parent"
    case "pd":
      return "step_child"
    case "dpu":
      return "co_parent_in_law"
    default:
      return "relative"
  }
}

export function kinshipFrom(
  index: FamilyIndex,
  people: KinPerson[],
  focusId: string,
): Map<string, Kin> {
  const focus = people.find((p) => p.id === focusId)
  const result = new Map<string, Kin>()
  if (!focus) return result
  const paths = shortestPaths(index, focusId)
  for (const person of people) {
    const path = paths.get(person.id)
    if (!path) continue
    let ended = false
    if (path.length === 1 && path[0] === "p") {
      const link = (index.partnersOf.get(focusId) ?? []).find(
        (l) => l.personAId === person.id || l.personBId === person.id,
      )
      ended = Boolean(link?.endReason === "divorced")
    }
    result.set(person.id, classify(path, person, focus, ended))
  }
  return result
}

// The i18n key for a kind and a gender: "kin.parent_m", "kin.cousin_u".
export function kinshipKey(kin: Kin, gender: string): `kin.${Kin}_${"m" | "f" | "u"}` {
  const suffix = gender === "male" ? "m" : gender === "female" ? "f" : "u"
  return `kin.${kin}_${suffix}`
}
