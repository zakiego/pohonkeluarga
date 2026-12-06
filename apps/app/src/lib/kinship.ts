import { compareAge, fullSiblings } from "./age"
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
  | "twin"
  | "half_sibling_paternal"
  | "half_sibling_maternal"
  | "half_sibling"
  | "step_sibling"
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

// One move along a family line: up to a parent, down to a child, or across
// to a partner.
export type KinStep = "u" | "d" | "p"
type Step = KinStep

export type KinPerson = { id: string; gender: string; birthDate: string | null; birthOrder?: number | null }

// How someone is reached from the focus: the moves, and the people met on the
// way, the focus first.
type Route = { steps: Step[]; ids: string[] }

// Breadth-first from the focus, so every person gets their shortest path.
// Blood steps (up, down) are tried before partner steps at each level, so a
// parent is found as a parent before they show up as a parent's partner.
function shortestPaths(index: FamilyIndex, focusId: string): Map<string, Route> {
  const routes = new Map<string, Route>([[focusId, { steps: [], ids: [focusId] }]])
  let frontier = [focusId]
  while (frontier.length) {
    const next: string[] = []
    for (const id of frontier) {
      const route = routes.get(id)!
      const moves: [Step, string[]][] = [
        ["u", parentIds(index, id)],
        ["d", childIds(index, id)],
        ["p", partnerIds(index, id)],
      ]
      for (const [step, ids] of moves) {
        for (const other of ids) {
          if (routes.has(other)) continue
          routes.set(other, { steps: [...route.steps, step], ids: [...route.ids, other] })
          next.push(other)
        }
      }
    }
    frontier = next
  }
  return routes
}

// The shortest line of people from one person to another, the same one their
// kinship label is read from. `ids` starts at `fromId` and ends at `toId`,
// and `steps[i]` is the move from `ids[i]` to `ids[i + 1]`. Null when no
// line of parents, children and partners joins them.
export type Connection = { ids: string[]; steps: KinStep[] }

export function connectionPath(index: FamilyIndex, fromId: string, toId: string): Connection | null {
  return shortestPaths(index, fromId).get(toId) ?? null
}

// Parents who count by blood or by law: biological and adopted, not step.
function realParents(index: FamilyIndex, id: string): Map<string, string> {
  return new Map((index.parentsOf.get(id) ?? []).filter((l) => l.kind !== "step").map((l) => [l.parentId, l.kind]))
}

// Two people with a parent in common. Twins share a full birth date. Half
// siblings share one parent while each has a different other one on record,
// so a sibling with a missing parent is never called half. Step siblings are
// joined only through a step link.
function siblingKind(index: FamilyIndex, person: KinPerson, focus: KinPerson, genderOf: (id: string) => string): Kin {
  const mine = realParents(index, focus.id)
  const theirs = realParents(index, person.id)
  const shared = [...mine.keys()].filter((id) => theirs.has(id))
  if (shared.length === 0) return "step_sibling"
  // Half comes first: two wives can give birth on the same day.
  if (shared.length === 1 && mine.size >= 2 && theirs.size >= 2) {
    const gender = genderOf(shared[0]!)
    return gender === "male" ? "half_sibling_paternal" : gender === "female" ? "half_sibling_maternal" : "half_sibling"
  }
  const a = parsePartialDate(focus.birthDate)
  const b = parsePartialDate(person.birthDate)
  if (a?.day && b?.day && a.year === b.year && a.month === b.month && a.day === b.day) return "twin"
  const age = compareAge(person, focus, fullSiblings(index, person.id, focus.id))
  return age === null ? "sibling" : age < 0 ? "older_sibling" : "younger_sibling"
}

type Context = {
  index: FamilyIndex
  focus: KinPerson
  partnershipEnded: boolean
  genderOf: (id: string) => string
  // The kind of the one parent link a single up or down step went through.
  linkKind: string | null
}

function classify(path: Step[], person: KinPerson, ctx: Context): Kin {
  const { focus, partnershipEnded } = ctx
  const p = path.join("")
  if (p === "") return "self"
  if (p === "u" && ctx.linkKind === "step") return "step_parent"
  if (p === "d" && ctx.linkKind === "step") return "step_child"
  if (/^u+$/.test(p)) return (["parent", "grandparent", "great_grandparent"] as const)[p.length - 1] ?? "ancestor"
  if (/^d+$/.test(p)) return (["child", "grandchild", "great_grandchild"] as const)[p.length - 1] ?? "descendant"
  switch (p) {
    case "ud":
      return siblingKind(ctx.index, person, focus, ctx.genderOf)
    case "upd":
      return "step_sibling"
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
  const routes = shortestPaths(index, focusId)
  const genders = new Map(people.map((p) => [p.id, p.gender]))
  const genderOf = (id: string) => genders.get(id) ?? "unknown"
  for (const person of people) {
    const path = routes.get(person.id)?.steps
    if (!path) continue
    let ended = false
    let linkKind: string | null = null
    if (path.length === 1 && path[0] === "p") {
      const link = (index.partnersOf.get(focusId) ?? []).find(
        (l) => l.personAId === person.id || l.personBId === person.id,
      )
      ended = Boolean(link?.endReason === "divorced")
    }
    if (path.length === 1 && path[0] === "u") {
      linkKind = (index.parentsOf.get(focusId) ?? []).find((l) => l.parentId === person.id)?.kind ?? null
    }
    if (path.length === 1 && path[0] === "d") {
      linkKind = (index.childrenOf.get(focusId) ?? []).find((l) => l.childId === person.id)?.kind ?? null
    }
    result.set(person.id, classify(path, person, { index, focus, partnershipEnded: ended, genderOf, linkKind }))
  }
  return result
}

// The i18n key for a kind and a gender: "kin.parent_m", "kin.cousin_u".
export function kinshipKey(kin: Kin, gender: string): `kin.${Kin}_${"m" | "f" | "u"}` {
  const suffix = gender === "male" ? "m" : gender === "female" ? "f" : "u"
  return `kin.${kin}_${suffix}`
}
