// Graph helpers over one tree's people and links. Pure, so the server and
// the tree view use the same rules.
import { comparePartialDates } from "./partial-date"

export type ParentLink = { id: string; parentId: string; childId: string; kind: string }
export type Partnership = {
  id: string
  personAId: string
  personBId: string
  startDate: string | null
  endDate: string | null
  endReason: string | null
}

export type FamilyIndex = {
  parentsOf: Map<string, ParentLink[]>
  childrenOf: Map<string, ParentLink[]>
  partnersOf: Map<string, Partnership[]>
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

export function indexFamily(links: ParentLink[], partnerships: Partnership[]): FamilyIndex {
  const parentsOf = new Map<string, ParentLink[]>()
  const childrenOf = new Map<string, ParentLink[]>()
  const partnersOf = new Map<string, Partnership[]>()
  for (const link of links) {
    push(parentsOf, link.childId, link)
    push(childrenOf, link.parentId, link)
  }
  for (const p of partnerships) {
    push(partnersOf, p.personAId, p)
    push(partnersOf, p.personBId, p)
  }
  return { parentsOf, childrenOf, partnersOf }
}

export function parentIds(index: FamilyIndex, personId: string): string[] {
  return (index.parentsOf.get(personId) ?? []).map((l) => l.parentId)
}

export function childIds(index: FamilyIndex, personId: string): string[] {
  return (index.childrenOf.get(personId) ?? []).map((l) => l.childId)
}

export function partnerIds(index: FamilyIndex, personId: string): string[] {
  return (index.partnersOf.get(personId) ?? []).map((p) => (p.personAId === personId ? p.personBId : p.personAId))
}

// People who share at least one parent, nearest first by how many they share.
// `order` sorts each of those groups (eldest first, with eldestFirstIds).
export function siblingIds(index: FamilyIndex, personId: string, order?: (ids: string[]) => string[]): string[] {
  const shared = new Map<string, number>()
  for (const parent of parentIds(index, personId)) {
    for (const child of childIds(index, parent)) {
      if (child !== personId) shared.set(child, (shared.get(child) ?? 0) + 1)
    }
  }
  const groups = new Map<number, string[]>()
  for (const [id, n] of shared) groups.set(n, [...(groups.get(n) ?? []), id])
  return [...groups.entries()].sort((a, b) => b[0] - a[0]).flatMap(([, ids]) => (order ? order(ids) : ids))
}

export function isAncestor(index: FamilyIndex, ancestorId: string, personId: string): boolean {
  const seen = new Set<string>()
  const stack = [personId]
  while (stack.length) {
    const current = stack.pop()!
    for (const parent of parentIds(index, current)) {
      if (parent === ancestorId) return true
      if (!seen.has(parent)) {
        seen.add(parent)
        stack.push(parent)
      }
    }
  }
  return false
}

// Why a parent link can't be added, or null when it can. `ignoreLinkId` leaves
// one existing link out, for checking a change to that link's kind.
export function parentLinkProblem(
  index: FamilyIndex,
  parentId: string,
  childId: string,
  kind: string,
  ignoreLinkId?: string,
): "self" | "exists" | "cycle" | "too_many_parents" | null {
  const links = (index.parentsOf.get(childId) ?? []).filter((l) => l.id !== ignoreLinkId)
  if (parentId === childId) return "self"
  if (links.some((l) => l.parentId === parentId)) return "exists"
  if (isAncestor(index, childId, parentId)) return "cycle"
  // Two biological parents is the most a person has. Adopted and step
  // parents can still be added on top.
  const biological = links.filter((l) => l.kind === "biological")
  if (kind === "biological" && biological.length >= 2) return "too_many_parents"
  return null
}

// A biological parent is born before their child. Adopted and step parents
// can be any age, and an unknown or too-vague date never blocks.
export function birthOrderProblem(parentBirth: string | null, childBirth: string | null): "parent_younger" | null {
  const order = comparePartialDates(parentBirth, childBirth)
  return order !== null && order >= 0 ? "parent_younger" : null
}

// Why two people can't be recorded as partners, or null when they can. A
// parent, grandparent, child or sibling (sharing a biological parent) is
// never a spouse. Cousins and in-laws can be, so they pass.
export function partnerProblem(index: FamilyIndex, a: string, b: string): "self" | "partner_ancestor" | "partner_sibling" | null {
  if (a === b) return "self"
  if (isAncestor(index, a, b) || isAncestor(index, b, a)) return "partner_ancestor"
  const bio = (id: string) => (index.parentsOf.get(id) ?? []).filter((l) => l.kind === "biological").map((l) => l.parentId)
  const parentsOfB = bio(b)
  if (bio(a).some((p) => parentsOfB.includes(p))) return "partner_sibling"
  return null
}

// What a new or changed parent link would do to a recorded marriage: make one
// spouse the other's parent, grandparent or child, or make them siblings.
// partnerProblem guards link_partners; this guards the other order, a link
// added after the marriage. A marriage that already broke the rule doesn't
// count, so old data doesn't block a new link elsewhere in the tree.
export function linkPartnerProblem(index: FamilyIndex, link: ParentLink): "partner_ancestor" | "partner_sibling" | null {
  const links = [...index.parentsOf.values()].flat().filter((l) => l.id !== link.id)
  const partnerships = [...new Map([...index.partnersOf.values()].flat().map((p) => [p.id, p])).values()]
  const after = indexFamily([...links, link], partnerships)
  for (const p of partnerships) {
    const problem = partnerProblem(after, p.personAId, p.personBId)
    if (problem && problem !== "self" && !partnerProblem(index, p.personAId, p.personBId)) return problem
  }
  return null
}

// A partnership can't end before it starts.
export function partnershipDateProblem(startDate: string | null, endDate: string | null): "end_before_start" | null {
  const order = comparePartialDates(endDate, startDate)
  return order !== null && order < 0 ? "end_before_start" : null
}

// Nobody dies before they're born.
export function lifeDateProblem(birthDate: string | null, deathDate: string | null): "death_before_birth" | null {
  const order = comparePartialDates(deathDate, birthDate)
  return order !== null && order < 0 ? "death_before_birth" : null
}

// The pair key a partnership is stored under, so one couple has one row.
export function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}
