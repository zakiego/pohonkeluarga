import { childIds, parentIds, partnerIds, type FamilyIndex } from "./family"

// The canvas draws one branch at a time: an ancestor at the top and everyone
// who descends from them, with partners beside each person. A person sits in
// several branches at once (their father's family, their mother's, their
// partner's), and branchesAround lists the ones worth switching between.
// bothSides pairs the father's and the mother's branch, so the canvas can
// draw the two side by side, joined at the parents.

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

// The people on the way down from an ancestor to one of their descendants,
// both ends included, shortest way first. Empty when there's no way down.
export function pathDown(index: FamilyIndex, rootId: string, targetId: string): string[] {
  const cameFrom = new Map<string, string | null>([[rootId, null]])
  const queue = [rootId]
  while (queue.length) {
    const id = queue.shift()!
    if (id === targetId) {
      const path: string[] = []
      for (let at: string | null = id; at !== null; at = cameFrom.get(at)!) path.unshift(at)
      return path
    }
    for (const child of childIds(index, id)) {
      if (!cameFrom.has(child)) {
        cameFrom.set(child, id)
        queue.push(child)
      }
    }
  }
  return []
}

// The value the canvas uses for the both sides view, next to branch roots.
export const BOTH_SIDES = "both"

export type BothSides = {
  // Drawn on the left: the father's branch when the genders say so.
  left: Branch
  right: Branch
}

// The father's branch and the mother's, to draw side by side. Only when the
// focus has two parents (not step parents) who each lead up to parents of
// their own. A parent with no parents in the tree (or a cap of one
// generation above) has no line to put beside the other, so the single
// branch stays. Also
// null when the right parent's line up runs through people the left branch
// draws (cousins who married through that line), because the two sides
// can't be pulled apart then.
export function bothSides(
  index: FamilyIndex,
  focusId: string,
  branches: Branch[],
  genderOf: (id: string) => string | undefined = () => undefined,
): BothSides | null {
  const parents = new Set(
    (index.parentsOf.get(focusId) ?? []).filter((l) => l.kind !== "step").map((l) => l.parentId),
  )
  const sides: Branch[] = []
  for (const branch of branches) {
    if (parents.has(branch.viaId) && branch.rootId !== branch.viaId && !sides.some((s) => s.viaId === branch.viaId)) sides.push(branch)
  }
  if (sides.length < 2) return null
  let [left, right] = sides as [Branch, Branch]
  if (genderOf(left.viaId) === "female" && genderOf(right.viaId) !== "female") [left, right] = [right, left]
  const rightLine = pathDown(index, right.rootId, right.viaId).slice(0, -1)
  if (rightLine.some((id) => left.memberIds.has(id))) return null
  return { left, right }
}
