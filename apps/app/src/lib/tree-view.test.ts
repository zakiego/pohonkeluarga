import { describe, expect, it } from "vitest"
import { defaultTreeView, isDefaultTreeView, parseTreeView, viewFromSearch, viewToSearch } from "./tree-view"

describe("parseTreeView", () => {
  it("falls back to the default with nothing saved", () => {
    expect(parseTreeView(null)).toEqual(defaultTreeView)
  })

  it("reads a saved view", () => {
    const saved = { above: 2, below: 0, formerPartners: false, kinLabels: false, years: true }
    expect(parseTreeView(JSON.stringify(saved))).toEqual(saved)
  })

  it("keeps all generations as null", () => {
    expect(parseTreeView(JSON.stringify({ above: null, below: 1 })).above).toBeNull()
  })

  it("drops values it doesn't know", () => {
    const view = parseTreeView(JSON.stringify({ above: 99, below: "2", years: "no", extra: 1 }))
    expect(view).toEqual(defaultTreeView)
  })

  it("survives broken JSON", () => {
    expect(parseTreeView("{nope")).toEqual(defaultTreeView)
    expect(parseTreeView("[1,2]")).toEqual(defaultTreeView)
  })

  it("tells the default view apart", () => {
    expect(isDefaultTreeView(defaultTreeView)).toBe(true)
    expect(isDefaultTreeView({ ...defaultTreeView, below: 1 })).toBe(false)
  })
})

describe("view in the URL", () => {
  it("writes only what differs from the default", () => {
    expect(viewToSearch(defaultTreeView)).toEqual({
      above: undefined,
      below: undefined,
      formerPartners: undefined,
      kinLabels: undefined,
      years: undefined,
    })
    expect(viewToSearch({ ...defaultTreeView, above: 2, years: false })).toMatchObject({ above: 2, years: false })
  })

  it("reads back what it wrote", () => {
    const view = { above: 0, below: 3, formerPartners: false, kinLabels: false, years: false }
    expect(viewFromSearch(viewToSearch(view) as Record<string, unknown>)).toEqual(view)
  })

  it("reads all as every generation", () => {
    expect(viewFromSearch({ above: "all" })).toEqual({ above: null })
  })

  it("leaves out values it doesn't know", () => {
    expect(viewFromSearch({ above: 99, below: "2", years: "no", focus: "abc" })).toEqual({})
  })
})
