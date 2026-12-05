import { describe, expect, it } from "vitest"
import type { Partnership } from "@/lib/family"
import type { PersonView } from "@/lib/person"
import { buildFamily } from "./family"
import { CARD_W, PARTNER_GAP, layoutBothSides, type SidesToJoin } from "./layout"

const person = (id: string) =>
  ({ id, name: id, nicknames: [], gender: "unknown", birthDate: null, birthOrder: null, birthPlace: null, deceased: false, deathDate: null, deathPlace: null, notes: null, photoKey: null }) as PersonView
const link = (parentId: string, childId: string, kind = "biological") => ({ id: `${parentId}-${childId}`, parentId, childId, kind })
const couple = (a: string, b: string, endReason: string | null = null): Partnership => ({
  id: `${a}+${b}`,
  personAId: a,
  personBId: b,
  startDate: null,
  endDate: null,
  endReason,
})

function familyOf(links: [string, string][], couples: Partnership[]) {
  const ids = new Set([...links.flat(), ...couples.flatMap((c) => [c.personAId, c.personBId])])
  return buildFamily([...ids].map(person), links.map(([p, c]) => link(p, c)), couples)
}

// Grandparents on both sides, an uncle and a cousin on each, and two kids.
const baseLinks: [string, string][] = [
  ["grandpa-f", "dad"],
  ["grandma-f", "dad"],
  ["grandpa-f", "uncle-f"],
  ["grandma-f", "uncle-f"],
  ["uncle-f", "cousin-f"],
  ["grandpa-m", "mom"],
  ["grandma-m", "mom"],
  ["grandpa-m", "aunt-m"],
  ["grandma-m", "aunt-m"],
  ["aunt-m", "cousin-m"],
  ["dad", "me"],
  ["mom", "me"],
  ["dad", "sister"],
  ["mom", "sister"],
  ["sister", "nephew"],
]
const baseCouples = [couple("grandpa-f", "grandma-f"), couple("grandpa-m", "grandma-m"), couple("dad", "mom")]
const sides: SidesToJoin = {
  left: { rootId: "grandpa-f", viaId: "dad" },
  right: { rootId: "grandpa-m", viaId: "mom" },
}

const at = (placed: { id: string; x: number; depth: number }[], id: string) => placed.find((p) => p.id === id)!

function expectNoOverlap(placed: { id: string; x: number; depth: number }[]) {
  const ids = placed.map((p) => p.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const a of placed) {
    for (const b of placed) {
      if (a !== b && a.depth === b.depth) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(CARD_W)
    }
  }
}

describe("layoutBothSides", () => {
  it("joins the two sides at the parents, each side with its own family", () => {
    const family = familyOf(baseLinks, baseCouples)
    const { placed, knots } = layoutBothSides(family, sides, { focusId: "me" })
    expect(placed.map((p) => p.id).sort()).toEqual([...family.byId.keys()].sort())
    expectNoOverlap(placed)
    const dad = at(placed, "dad")
    const mom = at(placed, "mom")
    expect(dad.depth).toBe(1)
    expect(mom.depth).toBe(1)
    // The father is the last card of his side's row, the mother the first of hers.
    expect(mom.x).toBeGreaterThanOrEqual(dad.x + CARD_W + PARTNER_GAP)
    expect(placed.filter((p) => p.depth === 1 && p.x > dad.x && p.x < mom.x)).toEqual([])
    expect(at(placed, "uncle-f").x).toBeLessThan(dad.x)
    expect(at(placed, "aunt-m").x).toBeGreaterThan(mom.x)
    expect(at(placed, "cousin-f").x).toBeLessThan(at(placed, "me").x)
    expect(at(placed, "cousin-m").x).toBeGreaterThan(at(placed, "sister").x)
    // The kids sit under the parents' line.
    const middle = (dad.x + CARD_W + mom.x) / 2
    expect(at(placed, "me").x).toBeLessThan(middle)
    expect(at(placed, "sister").x + CARD_W).toBeGreaterThan(middle)
    // One heart for each couple, the parents' one in the middle of their line.
    expect(knots).toHaveLength(3)
    expect(knots.some((k) => Math.abs(k.x - middle) < 1)).toBe(true)
  })

  it("lines the parents up when one side goes further back", () => {
    const family = familyOf([...baseLinks, ["great-grandpa-m", "grandpa-m"]], baseCouples)
    const { placed, depths } = layoutBothSides(
      family,
      { ...sides, right: { rootId: "great-grandpa-m", viaId: "mom" } },
      { focusId: "me" },
    )
    expect(depths).toBe(5)
    expect(at(placed, "great-grandpa-m").depth).toBe(0)
    expect(at(placed, "grandpa-f").depth).toBe(1)
    expect(at(placed, "dad").depth).toBe(2)
    expect(at(placed, "mom").depth).toBe(2)
    expectNoOverlap(placed)
  })

  it("draws someone in both branches once", () => {
    // The father's brother married the mother's sister, so their son is a
    // cousin on both sides.
    const family = familyOf(
      [...baseLinks, ["uncle-f", "double-cousin"], ["aunt-m", "double-cousin"]],
      [...baseCouples, couple("uncle-f", "aunt-m")],
    )
    const { placed } = layoutBothSides(family, sides, { focusId: "me" })
    expectNoOverlap(placed)
    expect(placed.filter((p) => p.id === "aunt-m")).toHaveLength(1)
    expect(placed.filter((p) => p.id === "double-cousin")).toHaveLength(1)
    // She's met first beside her husband on the father's side.
    expect(at(placed, "aunt-m").x).toBeLessThan(at(placed, "dad").x)
  })

  it("keeps the generations below and former partner settings", () => {
    const family = familyOf(
      [...baseLinks, ["dad", "half-brother"], ["ex", "half-brother"]],
      [...baseCouples, couple("dad", "ex", "divorced")],
    )
    const all = layoutBothSides(family, sides, { focusId: "me" })
    expect(all.placed.some((p) => p.id === "ex")).toBe(true)
    // The father's former wife sits on the outside, away from the mother.
    expect(at(all.placed, "ex").x).toBeLessThan(at(all.placed, "dad").x)
    expectNoOverlap(all.placed)

    const cut = layoutBothSides(family, sides, { focusId: "me", below: 0, formerPartners: false })
    const ids = new Set(cut.placed.map((p) => p.id))
    expect(ids.has("ex")).toBe(false)
    expect(ids.has("half-brother")).toBe(true)
    expect(ids.has("nephew")).toBe(false)
    expect(ids.has("me")).toBe(true)
  })

  it("falls back to the father's branch when a side has no way down", () => {
    const family = familyOf(baseLinks, baseCouples)
    const { placed } = layoutBothSides(family, { ...sides, right: { rootId: "mom", viaId: "mom" } }, { focusId: "me" })
    const ids = new Set(placed.map((p) => p.id))
    expect(ids.has("grandpa-f")).toBe(true)
    expect(ids.has("grandpa-m")).toBe(false)
  })
})
