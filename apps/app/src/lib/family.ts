// Graph helpers over one tree's people and links. Pure, so the server and
// the tree view use the same rules.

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

// Why a parent link can't be added, or null when it can.
export function parentLinkProblem(
  index: FamilyIndex,
  parentId: string,
  childId: string,
  kind: string,
): "self" | "exists" | "cycle" | "too_many_parents" | null {
  if (parentId === childId) return "self"
  if (parentIds(index, childId).includes(parentId)) return "exists"
  if (isAncestor(index, childId, parentId)) return "cycle"
  // Two biological parents is the most a person has. Adopted and step
  // parents can still be added on top.
  const biological = (index.parentsOf.get(childId) ?? []).filter((l) => l.kind === "biological")
  if (kind === "biological" && biological.length >= 2) return "too_many_parents"
  return null
}

// The pair key a partnership is stored under, so one couple has one row.
export function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}
