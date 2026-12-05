import { describe, expect, it } from "vitest"
import type { PersonView } from "@/lib/person"
import { buildFamily } from "./family"
import { layoutTree } from "./layout"

const person = (id: string, birthDate: string | null = null) =>
  ({ id, name: id, nicknames: [], gender: "unknown", birthDate, birthOrder: null, birthPlace: null, deceased: false, deathDate: null, deathPlace: null, notes: null, photoKey: null }) as PersonView
const link = (parentId: string, childId: string, kind = "biological") => ({ id: `${parentId}-${childId}`, parentId, childId, kind })

describe("layoutTree", () => {
  it("places a child's other parent even when the parents never married", () => {
    const family = buildFamily([person("dad"), person("mom"), person("kid")], [link("dad", "kid"), link("mom", "kid")], [])
    const { placed, knots } = layoutTree(family, "dad")
    expect(placed.map((p) => p.id).sort()).toEqual(["dad", "kid", "mom"])
    // No heart: they were never recorded as partners.
    expect(knots).toHaveLength(0)
  })

  it("draws a remarried mother's child from the biological father, not the stepfather", () => {
    const family = buildFamily(
      [person("mom"), person("dad"), person("stepdad"), person("kid")],
      [link("stepdad", "kid", "step"), link("mom", "kid"), link("dad", "kid")],
      [
        { id: "m1", personAId: "dad", personBId: "mom", startDate: null, endDate: null, endReason: "divorced" },
        { id: "m2", personAId: "mom", personBId: "stepdad", startDate: null, endDate: null, endReason: null },
      ],
    )
    const { placed, lines } = layoutTree(family, "mom")
    const x = (id: string) => placed.find((p) => p.id === id)!.x
    const childLine = lines.find((l) => l.kind === "biological")!
    const startX = Number(/^M([\d.]+)/.exec(childLine.d)![1])
    // The line leaves between mom and dad, the side away from stepdad.
    expect(Math.abs(startX - (x("mom") + x("dad") + 184) / 2)).toBeLessThan(1)
  })
  it("puts each marriage's children under that couple, eldest first", () => {
    // Mom married ex first (one child, born first), then husband (two).
    const family = buildFamily(
      [person("husband"), person("mom"), person("ex"), person("first", "1990"), person("a", "1995"), person("b", "1998")],
      [link("mom", "first"), link("ex", "first"), link("mom", "a"), link("husband", "a"), link("mom", "b"), link("husband", "b")],
      [
        { id: "m1", personAId: "husband", personBId: "mom", startDate: null, endDate: null, endReason: null },
        { id: "m2", personAId: "ex", personBId: "mom", startDate: null, endDate: null, endReason: "divorced" },
      ],
    )
    const { placed } = layoutTree(family, "mom")
    const x = (id: string) => placed.find((p) => p.id === id)!.x
    const row = ["first", "a", "b"].sort((p, q) => x(p) - x(q))
    // Whichever side each partner sits on, their children sit on that side.
    const exOnLeft = x("ex") < x("husband")
    expect(row).toEqual(exOnLeft ? ["first", "a", "b"] : ["a", "b", "first"])
  })

  it("keeps an adopted child's line on the adoptive couple when birth parents are on record", () => {
    const family = buildFamily(
      [person("amom"), person("adad"), person("bmom"), person("bdad"), person("kid")],
      [link("amom", "kid", "adopted"), link("adad", "kid", "adopted"), link("bmom", "kid"), link("bdad", "kid")],
      [{ id: "m1", personAId: "adad", personBId: "amom", startDate: null, endDate: null, endReason: null }],
    )
    const { placed } = layoutTree(family, "amom")
    expect(placed.map((p) => p.id).sort()).toEqual(["adad", "amom", "kid"])
  })
})
