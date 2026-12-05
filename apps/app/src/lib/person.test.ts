import { describe, expect, it } from "vitest"
import { cardNickname, initials, isUnnamed } from "./person"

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
  it("is true only for a blank name", () => {
    expect(isUnnamed({ name: "" })).toBe(true)
    expect(isUnnamed({ name: "  " })).toBe(true)
    expect(isUnnamed({ name: "Rina" })).toBe(false)
  })
})
