import { describe, expect, it } from "vitest"
import { demoLinks, demoPartnerships, demoPeople } from "./demo-family"
import { indexFamily } from "./family"
import { connectionPath, kinshipFrom, kinshipKey } from "./kinship"

describe("kinship from Budi", () => {
  const kin = kinshipFrom(indexFamily(demoLinks, demoPartnerships), demoPeople, "budi")

  it.each([
    ["budi", "self"],
    ["hasan", "parent"],
    ["rahman", "grandparent"],
    ["rina", "younger_sibling"],
    ["usman", "uncle_aunt"],
    ["dewi", "uncle_aunt"],
    ["fajar", "cousin"],
    ["fadhil", "nephew_niece"],
    ["sari", "partner"],
    ["wahyu", "parent_in_law"],
    ["agus", "sibling_in_law"],
    ["aditya", "child"],
    ["bagas", "child"],
    ["galih", "relative"],
  ])("%s is %s", (id, expected) => {
    expect(kin.get(id)).toBe(expected)
  })
})

describe("kinship edge cases", () => {
  const index = indexFamily(demoLinks, demoPartnerships)

  it("names a divorced partner as former", () => {
    expect(kinshipFrom(index, demoPeople, "usman").get("nurul")).toBe("former_partner")
  })

  it("names the other set of in-laws as besan", () => {
    expect(kinshipFrom(index, demoPeople, "hasan").get("wahyu")).toBe("co_parent_in_law")
  })

  it("calls a sibling Saudara when a birth date is missing", () => {
    expect(kinshipFrom(index, demoPeople, "bagas").get("aditya")).toBe("older_sibling")
    expect(kinshipFrom(index, demoPeople, "budi").get("rina")).toBe("younger_sibling")
    const noDate = demoPeople.map((person) => (person.id === "rina" ? { ...person, birthDate: null } : person))
    expect(kinshipFrom(index, noDate, "budi").get("rina")).toBe("sibling")
  })

  it("uses birth order for Kakak and Adik when dates are missing", () => {
    const withOrder = demoPeople.map((person) =>
      person.id === "bagas" ? { ...person, birthDate: null, birthOrder: 1 } : person.id === "aditya" ? { ...person, birthDate: null, birthOrder: 2 } : person,
    )
    expect(kinshipFrom(index, withOrder, "aditya").get("bagas")).toBe("older_sibling")
    expect(kinshipFrom(index, withOrder, "bagas").get("aditya")).toBe("younger_sibling")
  })

  it("ignores birth order between half-siblings", () => {
    const halves = indexFamily(
      [
        { id: "l1", parentId: "dad", childId: "x", kind: "biological" },
        { id: "l2", parentId: "first", childId: "x", kind: "biological" },
        { id: "l3", parentId: "dad", childId: "y", kind: "biological" },
        { id: "l4", parentId: "second", childId: "y", kind: "biological" },
      ],
      [],
    )
    const people = [
      { id: "dad", gender: "male", birthDate: null },
      { id: "first", gender: "female", birthDate: null },
      { id: "second", gender: "female", birthDate: null },
      { id: "x", gender: "male", birthDate: null, birthOrder: 2 },
      { id: "y", gender: "female", birthDate: null, birthOrder: 1 },
    ]
    // Seayah, never Kakak from y's birth order 1.
    expect(kinshipFrom(halves, people, "x").get("y")).toBe("half_sibling_paternal")
  })

  it("agrees with the sort when only one sibling has a birth order", () => {
    const people = demoPeople.map((person) =>
      person.id === "bagas" ? { ...person, birthDate: "2015", birthOrder: null } : person.id === "aditya" ? { ...person, birthDate: "2018", birthOrder: 1 } : person,
    )
    expect(kinshipFrom(index, people, "aditya").get("bagas")).toBe("older_sibling")
  })

  it("names a sibling through one shared father as seayah", () => {
    expect(kinshipFrom(index, demoPeople, "rizky").get("putri")).toBe("half_sibling_paternal")
    expect(kinshipFrom(index, demoPeople, "putri").get("rizky")).toBe("half_sibling_paternal")
  })

  it("names a partner's nephew and uncle like one's own", () => {
    // From Agus, married to Rina: her nephew Aditya and her uncle Usman.
    expect(kinshipFrom(index, demoPeople, "agus").get("aditya")).toBe("nephew_niece")
    expect(kinshipFrom(index, demoPeople, "agus").get("usman")).toBe("uncle_aunt")
  })

  it("builds a gendered message key", () => {
    expect(kinshipKey("parent", "female")).toBe("kin.parent_f")
    expect(kinshipKey("cousin", "unknown")).toBe("kin.cousin_u")
  })
})

describe("kinship in blended families", () => {
  const person = (id: string, gender: string, birthDate: string | null = null) => ({ id, gender, birthDate })
  const link = (parentId: string, childId: string, kind = "biological") => ({ id: `${parentId}-${childId}`, parentId, childId, kind })
  const couple = (a: string, b: string) => ({ id: `${a}-${b}`, personAId: a, personBId: b, startDate: null, endDate: null, endReason: null })
  // mom had kid with dad, then remarried stepdad, who has his own son.
  // mom and stepdad then had baby. twinA and twinB share a full birth date.
  const people = [
    person("mom", "female"),
    person("dad", "male"),
    person("stepdad", "male"),
    person("kid", "female", "2005-02-01"),
    person("stepson", "male", "2004"),
    person("baby", "male", "2015"),
    person("twinA", "female", "2010-03-04"),
    person("twinB", "male", "2010-03-04"),
    person("loner", "female", "2012"),
    person("wife2", "female"),
    person("sameDay", "male", "2010-03-04"),
  ]
  const links = [
    link("mom", "kid"),
    link("dad", "kid"),
    link("stepdad", "stepson"),
    link("stepdad", "kid", "step"),
    link("mom", "baby"),
    link("stepdad", "baby"),
    link("dad", "twinA"),
    link("dad", "twinB"),
    link("dad", "loner"),
    link("mom", "twinA"),
    link("mom", "twinB"),
    link("dad", "sameDay"),
    link("wife2", "sameDay"),
  ]
  const index = indexFamily(links, [couple("mom", "stepdad")])
  const kin = (from: string, to: string) => kinshipFrom(index, people, from).get(to)

  it("names twins", () => {
    expect(kin("twinA", "twinB")).toBe("twin")
  })

  it("names a co-wife's child born the same day as seayah, not a twin", () => {
    expect(kin("twinA", "sameDay")).toBe("half_sibling_paternal")
  })

  it("names a mother's child by another father as seibu", () => {
    expect(kin("kid", "baby")).toBe("half_sibling_maternal")
  })

  it("doesn't call a sibling half when the other parent is unknown", () => {
    expect(kin("twinA", "loner")).toBe("younger_sibling")
  })

  it("names a step link as step parent and step child", () => {
    expect(kin("kid", "stepdad")).toBe("step_parent")
    expect(kin("stepdad", "kid")).toBe("step_child")
  })

  it("names a step parent's own child as a step sibling", () => {
    expect(kin("kid", "stepson")).toBe("step_sibling")
  })
})

describe("connectionPath", () => {
  const index = indexFamily(demoLinks, demoPartnerships)

  it("goes up to the shared grandparent and down to a cousin", () => {
    expect(connectionPath(index, "budi", "fajar")).toEqual({
      ids: ["budi", "hasan", "rahman", "rukayah", "fajar"],
      steps: ["u", "u", "d", "d"],
    })
  })

  it("crosses a partner to reach in-laws", () => {
    expect(connectionPath(index, "budi", "wahyu")).toEqual({ ids: ["budi", "sari", "wahyu"], steps: ["p", "u"] })
  })

  it("is the same line the kinship label reads", () => {
    const kin = kinshipFrom(index, demoPeople, "budi")
    expect(kin.get("fajar")).toBe("cousin")
    expect(connectionPath(index, "budi", "fajar")!.steps.join("")).toBe("uudd")
  })

  it("is just the person when both ends are the same", () => {
    expect(connectionPath(index, "budi", "budi")).toEqual({ ids: ["budi"], steps: [] })
  })

  it("is null when no line joins them", () => {
    const apart = indexFamily([{ id: "l1", parentId: "a", childId: "b", kind: "biological" }], [])
    expect(connectionPath(apart, "a", "z")).toBeNull()
  })
})
