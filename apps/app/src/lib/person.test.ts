import { describe, expect, it } from "vitest"
import { cardNickname, compareNames, displayName, extraNicknames, initials, isUnnamed } from "./person"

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

describe("cardNickname", () => {
  it("shows the main nickname under a name it doesn't repeat", () => {
    expect(cardNickname({ name: "Idawati Repda", nicknames: ["Mama Yudi", "Ida"] })).toBe("Mama Yudi")
  })

  it("hides a nickname made only of words from the name", () => {
    expect(cardNickname({ name: "Budi Rahman", nicknames: ["budi"] })).toBeNull()
    expect(cardNickname({ name: "Hasan Rahman", nicknames: ["Hasan Rahman"] })).toBeNull()
  })

  it("is null without nicknames", () => {
    expect(cardNickname({ name: "Fatimah", nicknames: [] })).toBeNull()
  })
})

describe("isUnnamed", () => {
  it("is true only with no name and no nickname", () => {
    expect(isUnnamed({ name: "", nicknames: [] })).toBe(true)
    expect(isUnnamed({ name: "  ", nicknames: [] })).toBe(true)
    expect(isUnnamed({ name: "", nicknames: ["Halim"] })).toBe(false)
    expect(isUnnamed({ name: "Rina", nicknames: [] })).toBe(false)
  })
})

describe("a person known only by nickname", () => {
  const halim = { name: "", nicknames: ["Halim", "Im"] }

  it("shows the main nickname as their name", () => {
    expect(displayName(halim)).toBe("Halim")
    expect(displayName({ name: "Muhammad Halim", nicknames: ["Halim"] })).toBe("Muhammad Halim")
    expect(displayName({ name: "", nicknames: [] })).toBeNull()
  })

  it("doesn't repeat that nickname under the name", () => {
    expect(extraNicknames(halim)).toEqual(["Im"])
    expect(cardNickname(halim)).toBe("Im")
    expect(cardNickname({ name: "", nicknames: ["Halim"] })).toBeNull()
  })

  it("sorts by the name shown, with the nameless last", () => {
    const people = [
      { name: "", nicknames: [] },
      { name: "", nicknames: ["madina"] },
      { name: "Budi", nicknames: [] },
      { name: "", nicknames: ["Aji"] },
    ]
    expect([...people].sort(compareNames).map((p) => displayName(p))).toEqual(["Aji", "Budi", "madina", null])
  })
})
