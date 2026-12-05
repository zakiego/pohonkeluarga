import { describe, expect, it } from "vitest"
import {
  comparePartialDates,
  formatPartialDate,
  isPartialDate,
  joinPartialDate,
  parsePartialDate,
  partialDateProblem,
  yearsBetween,
} from "./partial-date"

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

describe("joining day, month and year fields", () => {
  it("keeps only the parts that are filled", () => {
    expect(joinPartialDate({ day: "", month: "", year: "" })).toBeNull()
    expect(joinPartialDate({ day: "", month: "", year: "1950" })).toBe("1950")
    expect(joinPartialDate({ day: "", month: "8", year: "1950" })).toBe("1950-08")
    expect(joinPartialDate({ day: "7", month: "8", year: "1950" })).toBe("1950-08-07")
  })

  it("leaves gaps in so the date fails the check", () => {
    expect(isPartialDate(joinPartialDate({ day: "17", month: "", year: "1950" })!)).toBe(false)
    expect(isPartialDate(joinPartialDate({ day: "", month: "8", year: "" })!)).toBe(false)
  })

  it("names what's wrong", () => {
    expect(partialDateProblem(null)).toBeNull()
    expect(partialDateProblem("1950-08-17")).toBeNull()
    expect(partialDateProblem("195")).toBe("dateYear")
    expect(partialDateProblem("-08")).toBe("dateYear")
    expect(partialDateProblem("0000")).toBe("dateYear")
    expect(partialDateProblem("1950--17")).toBe("dateMonth")
    expect(partialDateProblem("2023-02-30")).toBe("dateDay")
  })
})

describe("comparePartialDates", () => {
  it("compares as far as both dates go", () => {
    expect(comparePartialDates("1950", "1951")).toBeLessThan(0)
    expect(comparePartialDates("1950-06", "1950-02")).toBeGreaterThan(0)
    expect(comparePartialDates("1950-06-02", "1950-06-01")).toBeGreaterThan(0)
    expect(comparePartialDates("1950", "1950")).toBe(0)
  })

  it("can't tell when one date says more than the other", () => {
    expect(comparePartialDates("1950", "1950-06")).toBeNull()
    expect(comparePartialDates("1950-06", "1950-06-01")).toBeNull()
    expect(comparePartialDates(null, "1950")).toBeNull()
  })
})
