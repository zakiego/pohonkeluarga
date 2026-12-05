import { describe, expect, it } from "vitest"
import {
  birthOrderProblem,
  indexFamily,
  isAncestor,
  lifeDateProblem,
  linkPartnerProblem,
  orderedPair,
  parentLinkProblem,
  partnerIds,
  partnerProblem,
  partnershipDateProblem,
  siblingIds,
  type ParentLink,
} from "./family"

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

describe("real-family checks", () => {
  const index = indexFamily(links, partnerships)

  it("lets a link change kind without counting itself", () => {
    const adopted = indexFamily([link("a", "c"), link("b", "c"), { ...link("x", "c"), kind: "adopted" }], [])
    expect(parentLinkProblem(adopted, "x", "c", "biological", "x-c")).toBe("too_many_parents")
    const one = indexFamily([link("a", "c"), { ...link("x", "c"), kind: "adopted" }], [])
    expect(parentLinkProblem(one, "x", "c", "biological", "x-c")).toBeNull()
  })

  it("blocks a parent, grandparent or child as a partner", () => {
    expect(partnerProblem(index, "grandpa", "kid1")).toBe("partner_ancestor")
    expect(partnerProblem(index, "kid1", "dad")).toBe("partner_ancestor")
  })

  it("blocks full and half siblings as partners", () => {
    expect(partnerProblem(index, "kid1", "kid2")).toBe("partner_sibling")
    expect(partnerProblem(index, "kid1", "half")).toBe("partner_sibling")
  })

  it("blocks a parent link that makes a spouse a parent or grandparent", () => {
    expect(linkPartnerProblem(index, link("dad", "mom"))).toBe("partner_ancestor")
    expect(linkPartnerProblem(index, link("mom", "grandpa"))).toBe("partner_ancestor")
    expect(linkPartnerProblem(index, link("dad", "mom", "step"))).toBe("partner_ancestor")
  })

  it("blocks a biological parent link that makes spouses siblings", () => {
    expect(linkPartnerProblem(index, link("grandpa", "mom"))).toBe("partner_sibling")
    expect(linkPartnerProblem(index, link("grandpa", "mom", "adopted"))).toBeNull()
  })

  it("checks a link changing kind as the changed link", () => {
    const adopted = indexFamily([...links, link("grandpa", "mom", "adopted")], partnerships)
    expect(linkPartnerProblem(adopted, link("grandpa", "mom"))).toBe("partner_sibling")
  })

  it("allows a link that touches no marriage, and ignores a marriage already broken", () => {
    expect(linkPartnerProblem(index, link("grandpa", "half"))).toBeNull()
    const broken = indexFamily(links, [...partnerships, { id: "p2", personAId: "kid1", personBId: "kid2", startDate: null, endDate: null, endReason: null }])
    expect(linkPartnerProblem(broken, link("x", "y"))).toBeNull()
  })

  it("allows cousins and in-laws as partners", () => {
    const cousins = indexFamily([link("g", "p1"), link("g", "p2"), link("p1", "c1"), link("p2", "c2")], [])
    expect(partnerProblem(cousins, "c1", "c2")).toBeNull()
    expect(partnerProblem(index, "mom", "grandpa")).toBeNull()
  })

  it("needs a biological parent born before the child", () => {
    expect(birthOrderProblem("1990", "1980")).toBe("parent_younger")
    expect(birthOrderProblem("1980", "1980")).toBe("parent_younger")
    expect(birthOrderProblem("1960", "1980")).toBeNull()
    expect(birthOrderProblem("1980", "1980-05")).toBeNull()
    expect(birthOrderProblem(null, "1980")).toBeNull()
  })

  it("keeps a marriage's end after its start", () => {
    expect(partnershipDateProblem("2000", "1999")).toBe("end_before_start")
    expect(partnershipDateProblem("2000-06", "2000-06")).toBeNull()
    expect(partnershipDateProblem(null, "1999")).toBeNull()
  })

  it("keeps death after birth, allowing the same day", () => {
    expect(lifeDateProblem("1950-05-02", "1950-05-01")).toBe("death_before_birth")
    expect(lifeDateProblem("1950-05-02", "1950-05-02")).toBeNull()
  })
})
