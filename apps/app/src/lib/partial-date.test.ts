import { describe, expect, it } from "vitest"
import { formatPartialDate, isPartialDate, parsePartialDate, yearsBetween } from "./partial-date"

describe("partial dates", () => {
  it("parses year, month and day precision", () => {
    expect(parsePartialDate("1950")).toEqual({ year: 1950, month: undefined, day: undefined })
    expect(parsePartialDate("1950-08")).toEqual({ year: 1950, month: 8, day: undefined })
    expect(parsePartialDate("1950-08-17")).toEqual({ year: 1950, month: 8, day: 17 })
  })

  it("rejects dates that don't exist", () => {
    expect(isPartialDate("1950-13")).toBe(false)
    expect(isPartialDate("2023-02-29")).toBe(false)
    expect(isPartialDate("2024-02-29")).toBe(true)
    expect(isPartialDate("17-08-1950")).toBe(false)
  })

  it("formats only the parts that are known", () => {
    expect(formatPartialDate("1950", "en")).toBe("1950")
    expect(formatPartialDate("1950-08", "en")).toBe("Aug 1950")
    expect(formatPartialDate("1950-08-17", "en")).toBe("Aug 17, 1950")
    expect(formatPartialDate("1950-08-17", "id")).toBe("17 Agu 1950")
  })

  it("keeps years below 100 as written", () => {
    expect(formatPartialDate("0050", "en")).toBe("50")
    expect(isPartialDate("0004-02-29")).toBe(true)
    expect(isPartialDate("0001-02-29")).toBe(false)
    expect(isPartialDate("0000")).toBe(false)
  })

  it("counts whole years only when the months are known", () => {
    expect(yearsBetween("1950-08-17", "2026-08-16")).toBe(75)
    expect(yearsBetween("1950-08-17", "2026-08-17")).toBe(76)
    expect(yearsBetween("1950", "2026-12-05")).toBeNull()
  })
})
