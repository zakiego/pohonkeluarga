import { describe, expect, it } from "vitest"
import { demoLinks, demoPartnerships, demoPeople } from "@/lib/demo-family"
import type { PersonView } from "@/lib/person"
import { buildFamily } from "./family"
import { layoutTree } from "./layout"

const family = buildFamily(demoPeople as unknown as PersonView[], demoLinks, demoPartnerships)
const drawn = (options: Parameters<typeof layoutTree>[2]) => new Set(layoutTree(family, "rahman", options).placed.map((p) => p.id))

describe("layoutTree", () => {
  it("draws the whole branch by default", () => {
    const ids = drawn({})
    for (const id of ["rahman", "budi", "kirana", "nurul", "rizky"]) expect(ids.has(id)).toBe(true)
  })

  it("stops at the focus's own row with zero generations below", () => {
    const ids = drawn({ focusId: "budi", below: 0 })
    expect(ids.has("budi")).toBe(true)
    expect(ids.has("sari")).toBe(true)
    // Budi's children and his cousins' children share the next row.
    for (const id of ["aditya", "fadhil", "galih"]) expect(ids.has(id)).toBe(false)
  })

  it("keeps one row of children with one generation below", () => {
    const ids = drawn({ focusId: "budi", below: 1 })
    expect(ids.has("aditya")).toBe(true)
    expect(ids.has("galih")).toBe(true)
    expect(ids.has("kirana")).toBe(false)
  })

  it("hides a divorced partner but keeps their child", () => {
    const ids = drawn({ focusId: "budi", formerPartners: false })
    expect(ids.has("nurul")).toBe(false)
    expect(ids.has("rizky")).toBe(true)
    expect(ids.has("dewi")).toBe(true)
  })

  it("always draws the focus, even as a former partner", () => {
    expect(drawn({ focusId: "nurul", formerPartners: false }).has("nurul")).toBe(true)
  })
})
