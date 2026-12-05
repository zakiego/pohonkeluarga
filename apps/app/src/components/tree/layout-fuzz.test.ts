import { describe, expect, it } from "vitest"
import { bothSides, branchesAround } from "@/lib/branches"
import type { ParentLink, Partnership } from "@/lib/family"
import type { PersonView } from "@/lib/person"
import { buildFamily, type Family } from "./family"
import { checkLayout } from "./layout-check"
import { layoutBothSides, layoutTree } from "./layout"

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export function randomFamily(seed: number): Family {
  const r = rng(seed)
  const people: PersonView[] = []
  const links: ParentLink[] = []
  const pairs: Partnership[] = []
  const gen = new Map<string, number>()
  let n = 0
  const add = (g: number, gender?: "male" | "female") => {
    const id = `p${n++}`
    people.push({ id, name: id, nicknames: [], gender: gender ?? (r() < 0.5 ? "male" : "female"), birthDate: String(1900 + g * 25 + Math.floor(r() * 15)), birthOrder: null, birthPlace: null, deceased: false, deathDate: null, deathPlace: null, notes: null, photoKey: null } as PersonView)
    gen.set(id, g)
    return id
  }
  const marry = (a: string, b: string, end: string | null) =>
    pairs.push({ id: `m${pairs.length}`, personAId: a < b ? a : b, personBId: a < b ? b : a, startDate: null, endDate: null, endReason: end })
  const child = (p: string, c: string, kind = "biological") => links.push({ id: `${p}>${c}`, parentId: p, childId: c, kind })
  const grow = (id: string, g: number) => {
    if (g >= 3) return
    const marriages = r() < 0.15 ? 0 : r() < 0.6 ? 1 : r() < 0.8 ? 2 : 3
    for (let m = 0; m < marriages; m++) {
      const spouse = add(g)
      marry(id, spouse, m < marriages - 1 ? (r() < 0.6 ? "divorced" : "widowed") : null)
      // The spouse sometimes brings children from before.
      if (r() < 0.25) for (let k = 0; k < 1 + Math.floor(r() * 2); k++) child(spouse, add(g + 1))
      const kids = Math.floor(r() * 4)
      for (let k = 0; k < kids; k++) {
        const c = add(g + 1)
        child(id, c)
        child(spouse, c, r() < 0.1 ? "adopted" : "biological")
        if (people.length < 90) grow(c, g + 1)
      }
    }
    if (r() < 0.15) {
      const c = add(g + 1)
      child(id, c, "adopted")
    }
  }
  const root = add(0, "male")
  grow(root, 0)
  // Cross links a real family makes.
  const same = (g: number) => people.filter((p) => gen.get(p.id) === g).map((p) => p.id)
  for (let t = 0; t < 3; t++) {
    const row = same(2)
    if (row.length > 3 && r() < 0.6) {
      const a = row[Math.floor(r() * row.length)]!
      const b = row[Math.floor(r() * row.length)]!
      const shareParent = links.some((l) => l.childId === a && links.some((m) => m.childId === b && m.parentId === l.parentId))
      if (a !== b && !shareParent && !pairs.some((p) => (p.personAId === a || p.personBId === a) && (p.personAId === b || p.personBId === b))) marry(a, b, null)
    }
  }
  if (r() < 0.4) {
    // A grandparent adopts a grandchild.
    const g2 = same(2).filter((id) => links.some((l) => l.childId === id))
    const kid = g2[Math.floor(r() * g2.length)]
    const parent = kid && links.find((l) => l.childId === kid)?.parentId
    const grand = parent && links.find((l) => l.childId === parent)?.parentId
    if (kid && grand && !links.some((l) => l.parentId === grand && l.childId === kid)) child(grand, kid, "adopted")
  }
  return buildFamily(people, links, pairs)
}

// Random families with remarriages, stepchildren, adoptions, cousin
// marriages and grandparent adoptions, seen from the root and from a few
// people deeper down: no layout overlaps, hides a link, or crosses lines
// that aren't far links.
describe("layout on random families", () => {
  it("stays readable", { timeout: 60000 }, () => {
    for (let seed = 1; seed <= 150; seed++) {
      const family = randomFamily(seed)
      const views: [string, ReturnType<typeof layoutTree>][] = [["root", layoutTree(family, "p0", { focusId: "p0" })]]
      for (const focus of family.people.filter((_, i) => i % 9 === 4).slice(0, 4)) {
        const branches = branchesAround(family.index, focus.id)
        if (branches[0]) views.push([`${focus.id}@branch`, layoutTree(family, branches[0].rootId, { focusId: focus.id })])
        const both = bothSides(family.index, focus.id, branches, (id) => family.byId.get(id)?.gender)
        if (both) views.push([`${focus.id}@both`, layoutBothSides(family, both, { focusId: focus.id })])
        views.push([`${focus.id}@trimmed`, layoutTree(family, branches[0]?.rootId ?? focus.id, { focusId: focus.id, formerPartners: false, below: 1 })])
      }
      for (const [view, layout] of views) {
        const r = checkLayout(family, layout)
        const far = (i: number) => Boolean(layout.lines[i]!.far)
        const problems = {
          duplicates: r.duplicates.length,
          overlaps: r.overlaps.length,
          throughCards: r.throughCards.length,
          crossings: r.crossings.filter(([a, b]) => !far(a) && !far(b)).length,
          hiddenLinks: r.hiddenLinks.length,
        }
        expect({ seed, view, ...problems }).toEqual({ seed, view, duplicates: 0, overlaps: 0, throughCards: 0, crossings: 0, hiddenLinks: 0 })
      }
    }
  })
})
