import { describe, expect, it } from "vitest"
import { demoLinks, demoPartnerships, demoPeople } from "@/lib/demo-family"
import { connectionPath } from "@/lib/kinship"
import type { PersonView } from "@/lib/person"
import { fixtureTree } from "@/lib/worst-family"
import { buildFamily, type Family } from "./family"
import { CARD_H, CARD_W, layoutConnection } from "./layout"

const family = buildFamily(demoPeople as unknown as PersonView[], demoLinks, demoPartnerships)
const layout = (from: string, to: string) => layoutConnection(family, connectionPath(family.index, from, to)!)
const at = (result: ReturnType<typeof layout>, id: string) => result.placed.find((p) => p.id === id)!

const overlaps = (result: ReturnType<typeof layout>) =>
  result.placed.some((a, i) =>
    result.placed.some(
      (b, j) => i < j && Math.abs(a.x - b.x) < CARD_W && Math.abs(a.y - b.y) < CARD_H,
    ),
  )

describe("layoutConnection", () => {
  it("draws only the people on the line", () => {
    expect(layout("budi", "fajar").placed.map((p) => p.id)).toEqual(["budi", "hasan", "rahman", "rukayah", "fajar"])
  })

  it("puts the shared grandparent on top, centered over both sides", () => {
    const result = layout("budi", "fajar")
    const top = at(result, "rahman")
    expect(top.depth).toBe(0)
    expect(at(result, "budi").depth).toBe(2)
    expect(at(result, "fajar").depth).toBe(2)
    expect(top.x).toBe((at(result, "hasan").x + at(result, "rukayah").x) / 2)
    expect(result.lines).toHaveLength(4)
  })

  it("sets a partner beside, with a heart", () => {
    const result = layout("budi", "wahyu")
    expect(at(result, "sari").y).toBe(at(result, "budi").y)
    expect(at(result, "wahyu").depth).toBeLessThan(at(result, "sari").depth)
    expect(result.knots).toHaveLength(1)
    expect(result.lines.map((l) => l.kind)).toEqual(["partner", "biological"])
  })

  const trees: [string, Family][] = [
    ["demo", family],
    ...(["worst", "blended"] as const).map((mode): [string, Family] => {
      const fixture = fixtureTree(mode)
      return [mode, buildFamily(fixture.people, fixture.links, fixture.partnerships)]
    }),
  ]
  it.each(trees)("never overlaps cards on any line in the %s family", (_, tree) => {
    for (const a of tree.people)
      for (const b of tree.people) {
        const path = connectionPath(tree.index, a.id, b.id)
        if (path) expect(overlaps(layoutConnection(tree, path)), `${a.id} to ${b.id}`).toBe(false)
      }
  })

  it("sets two people with no line side by side", () => {
    const result = layoutConnection(family, { ids: ["budi", "kirana"], steps: [] })
    expect(result.lines).toHaveLength(0)
    expect(at(result, "kirana").y).toBe(at(result, "budi").y)
    expect(overlaps(result)).toBe(false)
  })
})
