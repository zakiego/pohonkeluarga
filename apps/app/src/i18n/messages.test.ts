import { describe, expect, it } from "vitest"
import { format, translate } from "./format"
import { en } from "./messages/en"
import { id } from "./messages/id"

function keys(node: object, prefix = ""): string[] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : keys(value as object, `${prefix}${key}.`),
  )
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)/g)].map((m) => m[1]!).sort()
}

describe("messages", () => {
  it("has the same keys in both locales", () => {
    expect(keys(en).sort()).toEqual(keys(id).sort())
  })

  it("uses the same placeholders in both locales", () => {
    for (const key of keys(id)) {
      const lookup = (root: object) => key.split(".").reduce<unknown>((n, k) => (n as Record<string, unknown>)[k], root)
      expect(placeholders(lookup(en) as string), key).toEqual(placeholders(lookup(id) as string))
    }
  })
})

describe("format", () => {
  it("fills names", () => {
    expect(format("Hi {name}", { name: "Sari" })).toBe("Hi Sari")
  })

  it("picks plural forms", () => {
    const people = "{count, plural, one {# person} other {# people}}"
    expect(format(people, { count: 1 }, "en")).toBe("1 person")
    expect(format(people, { count: 1200 }, "en")).toBe("1,200 people")
  })

  it("translates with the default locale", () => {
    expect(translate("id", "trees.people", { count: 3 })).toBe("3 orang")
    expect(translate("en", "trees.people", { count: 3 })).toBe("3 people")
  })
})
