import { describe, expect, it } from "vitest"
import { bothSides, branchesAround } from "@/lib/branches"
import { buildFamily } from "./family"
import { checkLayout } from "./layout-check"
import { layoutBothSides, layoutTree } from "./layout"
import { blendedFamily, scenarios } from "./layout-scenarios"

type Layout = ReturnType<typeof layoutTree>

// What a readable layout never does. Far lines (links to someone drawn
// elsewhere) may cross other lines, but never run through a card.
function expectReadable(family: Parameters<typeof checkLayout>[0], layout: Layout) {
  const r = checkLayout(family, layout)
  const far = (i: number) => Boolean(layout.lines[i]!.far)
  expect(r.duplicates).toEqual([])
  expect(r.overlaps).toEqual([])
  expect(r.throughCards).toEqual([])
  expect(r.crossings.filter(([a, b]) => !far(a) && !far(b))).toEqual([])
  expect(r.hiddenLinks).toEqual([])
}

describe("layout on hard family shapes", () => {
  for (const s of scenarios) {
    it(`stays readable: ${s.name}`, () => {
      for (const root of s.roots) expectReadable(s.family, layoutTree(s.family, root, { focusId: s.focus }))
      if (s.focus) {
        const both = bothSides(s.family.index, s.focus, branchesAround(s.family.index, s.focus), (id) => s.family.byId.get(id)?.gender)
        if (both) expectReadable(s.family, layoutBothSides(s.family, both, { focusId: s.focus }))
      }
    })
  }

  const scenario = (name: string) => scenarios.find((s) => s.name === name)!
  const at = (layout: Layout, id: string) => layout.placed.find((p) => p.id === id)

  it("draws a spouse's children from before as stepchildren", () => {
    const s = scenario("unmarried parents, then marriage")
    expect(at(layoutTree(s.family, "f"), "wk")).toBeDefined()
  })

  it("leaves out a former spouse's children with someone else", () => {
    const s = scenario("chain of remarriages")
    expect(at(layoutTree(s.family, "m"), "s1")).toBeUndefined()
  })

  it("keeps a grandchild a grandparent adopted with the birth parents, a row down", () => {
    const s = scenario("grandparent adoption")
    const layout = layoutTree(s.family, "gm")
    expect(at(layout, "c")!.depth).toBe(at(layout, "d")!.depth + 1)
    expect(layout.lines.some((l) => l.far && l.kind === "adopted")).toBe(true)
  })

  it("links a cousin who married in to her own parents with a far line", () => {
    const s = scenario("cousin marriage")
    const layout = layoutTree(s.family, "g")
    expect(layout.lines.filter((l) => l.far)).toHaveLength(1)
  })

  it("drops a couple's lines below their cards before they spread", () => {
    const s = scenario("wide and remarried")
    const layout = layoutTree(s.family, "r")
    const fromKnot = layout.lines.filter((l) => /^M[\d.]+ 40V/.test(l.d))
    expect(fromKnot.length).toBeGreaterThan(0)
  })

  it("keeps the blended dev family readable", () => {
    const family = buildFamily(blendedFamily.people, blendedFamily.links, blendedFamily.partnerships)
    const layout = layoutTree(family, "ahmad", { focusId: "ahmad" })
    expect(layout.placed).toHaveLength(family.people.length)
    expectReadable(family, layout)
  })
})
