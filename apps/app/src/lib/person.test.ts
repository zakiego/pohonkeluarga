import { describe, expect, it } from "vitest"
import { compareBirth, initials } from "./person"

describe("initials", () => {
  it("takes the first and last word", () => {
    expect(initials("Abdul Rahman")).toBe("AR")
    expect(initials("Muhammad Fadhil Ramadhan Kusumawardhana")).toBe("MK")
    expect(initials("Jo")).toBe("J")
  })

  it("skips titles and degrees", () => {
    expect(initials("H. Ahmad Dahlan, S.Pd.I.")).toBe("AD")
    expect(initials("Prof. Dr. Ir. Raden Mas Hadiningrat, S.H., Ph.D.")).toBe("RH")
    expect(initials("Budi S.")).toBe("BS")
    expect(initials("Dr.")).toBe("D")
    expect(initials(", S.H.")).toBe("S")
  })

  it("never splits a character", () => {
    expect(initials("🌸 Melati Putri")).toBe("MP")
    expect(initials("林美玲")).toBe("林")
    expect(initials("Nguyễn Thị Hương")).toBe("NH")
    expect(initials("🌸")).toBe("🌸")
  })
})

describe("compareBirth", () => {
  const sorted = (people: { id: string; birthDate: string | null; birthOrder?: number | null }[]) =>
    [...people].sort(compareBirth).map((p) => p.id)

  it("sorts by birth order when no dates are known", () => {
    expect(
      sorted([
        { id: "c", birthDate: null, birthOrder: 3 },
        { id: "a", birthDate: null, birthOrder: 1 },
        { id: "b", birthDate: null, birthOrder: 2 },
      ]),
    ).toEqual(["a", "b", "c"])
  })

  it("lets birth order win over dates", () => {
    expect(
      sorted([
        { id: "a", birthDate: "1990", birthOrder: 2 },
        { id: "b", birthDate: "1995", birthOrder: 1 },
      ]),
    ).toEqual(["b", "a"])
  })

  it("falls back to the most precise date, then keeps the given order", () => {
    expect(
      sorted([
        { id: "none", birthDate: null },
        { id: "june", birthDate: "1980-06" },
        { id: "march", birthDate: "1980-03-02" },
        { id: "none2", birthDate: null },
      ]),
    ).toEqual(["march", "june", "none", "none2"])
  })
})
