import { describe, expect, it } from "vitest"
import { indexFamily, isAncestor, orderedPair, parentLinkProblem, partnerIds, siblingIds, type ParentLink } from "./family"

const link = (parentId: string, childId: string, kind = "biological"): ParentLink => ({
  id: `${parentId}-${childId}`,
  parentId,
  childId,
  kind,
})

// grandpa + grandma -> dad; dad + mom -> kid1, kid2; dad + other -> half
const links = [
  link("grandpa", "dad"),
  link("grandma", "dad"),
  link("dad", "kid1"),
  link("mom", "kid1"),
  link("dad", "kid2"),
  link("mom", "kid2"),
  link("dad", "half"),
]
const partnerships = [
  { id: "p1", personAId: "dad", personBId: "mom", startDate: null, endDate: null, endReason: null },
]

describe("family index", () => {
  const index = indexFamily(links, partnerships)

  it("finds partners from either side", () => {
    expect(partnerIds(index, "mom")).toEqual(["dad"])
    expect(partnerIds(index, "dad")).toEqual(["mom"])
  })

  it("lists full siblings before half siblings", () => {
    expect(siblingIds(index, "kid1")).toEqual(["kid2", "half"])
  })

  it("walks ancestors", () => {
    expect(isAncestor(index, "grandpa", "kid1")).toBe(true)
    expect(isAncestor(index, "kid1", "grandpa")).toBe(false)
  })

  it("refuses links that make a loop or repeat", () => {
    expect(parentLinkProblem(index, "kid1", "kid1", "biological")).toBe("self")
    expect(parentLinkProblem(index, "dad", "kid1", "biological")).toBe("exists")
    expect(parentLinkProblem(index, "kid1", "grandpa", "biological")).toBe("cycle")
  })

  it("allows two biological parents and adoptive ones on top", () => {
    expect(parentLinkProblem(index, "grandma", "kid1", "biological")).toBe("too_many_parents")
    expect(parentLinkProblem(index, "grandma", "kid1", "adopted")).toBeNull()
    expect(parentLinkProblem(index, "mom", "half", "step")).toBeNull()
  })

  it("orders a pair the same way both times", () => {
    expect(orderedPair("b", "a")).toEqual(orderedPair("a", "b"))
  })
})
