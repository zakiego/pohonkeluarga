// Who is older, for sorting siblings and for Kakak and Adik. Both use
// compareAge, so the tree never shows someone first and then calls them Adik.
import type { FamilyIndex } from "./family"
import { parsePartialDate } from "./partial-date"

export type AgeFacts = { id: string; birthDate: string | null; birthOrder?: number | null }

// Same parents, all of them recorded. A birth order is a place among one set
// of siblings, so "Anak ke-2" of one marriage says nothing next to a child of
// another marriage. Step parents don't count: a stepfather recorded on one
// child doesn't make two full siblings half.
export function fullSiblings(index: FamilyIndex, a: string, b: string): boolean {
  const parents = (id: string) => (index.parentsOf.get(id) ?? []).filter((l) => l.kind !== "step").map((l) => l.parentId)
  const pa = parents(a)
  const pb = parents(b)
  return pa.length > 0 && pa.length === pb.length && pa.every((p) => pb.includes(p))
}

// Below zero when a is older, null when the facts can't tell. Between full
// siblings, a birth order set on both wins over dates, because a family sets
// it on purpose. Otherwise birth dates decide, as precise as both are known.
export function compareAge(a: AgeFacts, b: AgeFacts, sameParents: boolean): number | null {
  if (sameParents && a.birthOrder && b.birthOrder && a.birthOrder !== b.birthOrder) return a.birthOrder - b.birthOrder
  const da = parsePartialDate(a.birthDate)
  const db = parsePartialDate(b.birthDate)
  if (!da || !db) return null
  if (!da.month || !db.month) return da.year === db.year ? null : da.year - db.year
  return dateKey(a) - dateKey(b)
}

function dateKey(person: Pick<AgeFacts, "birthDate">): number {
  const date = parsePartialDate(person.birthDate)
  return date ? date.year * 10000 + (date.month ?? 0) * 100 + (date.day ?? 0) : Infinity
}

// Eldest first, never against compareAge: someone goes next only when nobody
// left is known to be older. Among those, the earliest birth date goes first,
// and people with no date keep their given order. When the facts contradict
// each other (a loop of "older than"), the earliest date breaks the loop.
export function eldestFirst<T extends AgeFacts>(index: FamilyIndex, people: T[], compare = compareAge): T[] {
  const n = people.length
  const older = people.map((a, i) =>
    people.map((b, j) => i !== j && (compare(a, b, fullSiblings(index, a.id, b.id)) ?? 0) < 0),
  )
  const keys = people.map(dateKey)
  const left = people.map((_, i) => i)
  const out: T[] = []
  while (out.length < n) {
    const ready = left.filter((i) => !left.some((j) => older[j][i]))
    const pool = ready.length ? ready : left
    const pick = pool.reduce((best, i) => (keys[i] < keys[best] ? i : best))
    out.push(people[pick])
    left.splice(left.indexOf(pick), 1)
  }
  return out
}

// eldestFirst for ids. An id missing from byId counts as someone with no
// birth facts.
export function eldestFirstIds(index: FamilyIndex, ids: string[], byId: Map<string, AgeFacts>): string[] {
  return eldestFirst(
    index,
    ids.map((id) => byId.get(id) ?? { id, birthDate: null }),
  ).map((p) => p.id)
}

// One parent's children, in the order to list them under that parent. Like
// eldestFirst, except that two children who both have a birth order (sorted
// by hand) follow it even across marriages. A child added after a sort, with
// no birth order, goes by age and doesn't undo the sort. Kakak and Adik still
// come from compareAge, so between half siblings dates decide those.
export function childrenInOrder(index: FamilyIndex, ids: string[], byId: Map<string, AgeFacts>): string[] {
  const handOrder = (a: AgeFacts, b: AgeFacts, sameParents: boolean) =>
    a.birthOrder && b.birthOrder && a.birthOrder !== b.birthOrder ? a.birthOrder - b.birthOrder : compareAge(a, b, sameParents)
  return eldestFirst(
    index,
    ids.map((id) => byId.get(id) ?? { id, birthDate: null }),
    handOrder,
  ).map((p) => p.id)
}
