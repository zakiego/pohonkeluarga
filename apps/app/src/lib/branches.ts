import { childIds, parentIds, partnerIds, type FamilyIndex } from "./family"

// The canvas draws one branch at a time: an ancestor at the top and everyone
// who descends from them, with partners beside each person. A person sits in
// several branches at once (their father's family, their mother's, their
// partner's), and branchesAround lists the ones worth switching between.

export type Branch = {
  // The eldest person in the branch, drawn at the top.
  rootId: string
  // Who the focus person reaches the branch through: a parent, a partner, or
  // the focus person themselves when they have no parents in the tree.
  viaId: string
  memberIds: Set<string>
}

// Everyone the canvas draws for a root: the root, their descendants, and the
// partners of each.
export function branchMembers(index: FamilyIndex, rootId: string): Set<string> {
  const members = new Set<string>()
  const descended = new Set<string>()
  const stack = [rootId]
  while (stack.length) {
    const id = stack.pop()!
    if (descended.has(id)) continue
    descended.add(id)
    members.add(id)
    for (const partner of partnerIds(index, id)) members.add(partner)
    stack.push(...childIds(index, id))
  }
  return members
}

// The ancestors at the top of each line above one person, first parent's
// line first: the ones with no parents, or the ones `steps` generations up
// when the walk stops there. A person with no parents is their own root.
function rootsAbove(index: FamilyIndex, personId: string, steps: number): string[] {
  const roots: string[] = []
  const seen = new Set<string>()
  const walk = (id: string, left: number) => {
    if (seen.has(id)) return
    seen.add(id)
    const parents = parentIds(index, id)
    if (parents.length === 0 || left <= 0) roots.push(id)
    else parents.forEach((parent) => walk(parent, left - 1))
  }
  walk(personId, steps)
  return roots
}

const within = (inner: Set<string>, outer: Set<string>) => [...inner].every((id) => outer.has(id))

// The branches the focus person belongs to: through each parent, then
// through each partner. The first one is the default view. `above` caps how
// many generations over the focus a branch starts; null goes to the top.
export function branchesAround(index: FamilyIndex, focusId: string, above: number | null = null): Branch[] {
  const limit = above ?? Infinity
  const parents = limit > 0 ? parentIds(index, focusId) : []
  // A parent is one generation up already, a partner is level with the focus.
  const vias: [string, number][] = [
    ...(parents.length ? parents.map((id): [string, number] => [id, limit - 1]) : [[focusId, 0] as [string, number]]),
    ...partnerIds(index, focusId).map((id): [string, number] => [id, limit]),
  ]
  const candidates: Branch[] = []
  for (const [viaId, steps] of vias) {
    for (const rootId of rootsAbove(index, viaId, steps)) {
      if (candidates.some((c) => c.rootId === rootId)) continue
      candidates.push({ rootId, viaId, memberIds: branchMembers(index, rootId) })
    }
  }
  // A branch that fits inside another one shows nobody new, so it goes. Of
  // two branches with the same people (a couple at the top), the first stays.
  return candidates.filter(
    (branch, i) =>
      !candidates.some(
        (other, j) =>
          j !== i &&
          within(branch.memberIds, other.memberIds) &&
          (other.memberIds.size > branch.memberIds.size || j < i),
      ),
  )
}
