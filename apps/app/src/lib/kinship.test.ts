import { describe, expect, it } from "vitest"
import { demoLinks, demoPartnerships, demoPeople } from "./demo-family"
import { indexFamily } from "./family"
import { kinshipFrom, kinshipKey } from "./kinship"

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
    expect(kinshipFrom(index, demoPeople, "rizky").get("putri")).toBe("younger_sibling")
    const noDate = demoPeople.map((person) => (person.id === "putri" ? { ...person, birthDate: null } : person))
    expect(kinshipFrom(index, noDate, "rizky").get("putri")).toBe("sibling")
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
    expect(kinshipFrom(halves, people, "x").get("y")).toBe("sibling")
  })

  it("agrees with the sort when only one sibling has a birth order", () => {
    const people = demoPeople.map((person) =>
      person.id === "bagas" ? { ...person, birthDate: "2015", birthOrder: null } : person.id === "aditya" ? { ...person, birthDate: "2018", birthOrder: 1 } : person,
    )
    expect(kinshipFrom(index, people, "aditya").get("bagas")).toBe("older_sibling")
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
