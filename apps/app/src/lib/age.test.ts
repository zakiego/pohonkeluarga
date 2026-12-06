import { describe, expect, it } from "vitest"
import { type AgeFacts, childrenInOrder, compareAge, eldestFirst } from "./age"
import { indexFamily, type ParentLink } from "./family"

// Everyone in `kids` is a child of every parent in `parents`.
function links(families: { parents: string[]; kids: string[] }[]): ParentLink[] {
  return families.flatMap(({ parents, kids }) =>
    parents.flatMap((parentId) => kids.map((childId) => ({ id: `${parentId}-${childId}`, parentId, childId, kind: "biological" }))),
  )
}

const sorted = (families: { parents: string[]; kids: string[] }[], people: AgeFacts[]) =>
  eldestFirst(indexFamily(links(families), []), people).map((p) => p.id)

describe("eldestFirst", () => {
  const full = [{ parents: ["dad", "mom"], kids: ["a", "b", "c", "d"] }]

  it("sorts full siblings by birth order when no dates are known", () => {
    expect(
      sorted(full, [
        { id: "c", birthDate: null, birthOrder: 3 },
        { id: "a", birthDate: null, birthOrder: 1 },
        { id: "b", birthDate: null, birthOrder: 2 },
      ]),
    ).toEqual(["a", "b", "c"])
  })

  it("lets birth order win over dates between full siblings", () => {
    expect(
      sorted(full, [
        { id: "a", birthDate: "1990", birthOrder: 2 },
        { id: "b", birthDate: "1995", birthOrder: 1 },
      ]),
    ).toEqual(["b", "a"])
  })

  it("doesn't put a child with a birth order ahead of an older sibling without one", () => {
    expect(
      sorted(full, [
        { id: "a", birthDate: "1990", birthOrder: 2 },
        { id: "b", birthDate: "1985" },
      ]),
    ).toEqual(["b", "a"])
  })

  it("ignores birth order between half-siblings and uses their dates", () => {
    const halves = [
      { parents: ["dad", "first"], kids: ["x"] },
      { parents: ["dad", "second"], kids: ["y"] },
    ]
    expect(
      sorted(halves, [
        { id: "y", birthDate: "1990", birthOrder: 1 },
        { id: "x", birthDate: "1980", birthOrder: 2 },
      ]),
    ).toEqual(["x", "y"])
  })

  it("keeps birth order between full siblings when one also has a step parent", () => {
    const withStep = [
      { parents: ["dad", "mom"], kids: ["a", "b"] },
      { parents: ["stepdad"], kids: ["b"] },
    ]
    const index = indexFamily(
      links(withStep).map((l) => (l.parentId === "stepdad" ? { ...l, kind: "step" } : l)),
      [],
    )
    expect(
      eldestFirst(index, [
        { id: "a", birthDate: "1990", birthOrder: 2 },
        { id: "b", birthDate: "1995", birthOrder: 1 },
      ]).map((p) => p.id),
    ).toEqual(["b", "a"])
  })

  it("falls back to the most precise date, then keeps the given order", () => {
    expect(
      sorted(full, [
        { id: "none", birthDate: null },
        { id: "june", birthDate: "1980-06" },
        { id: "march", birthDate: "1980-03-02" },
        { id: "none2", birthDate: null },
      ]),
    ).toEqual(["march", "june", "none", "none2"])
  })

  it("still returns everyone when the facts contradict each other", () => {
    // c is Anak ke-1 and a Anak ke-2, but a and b disagree by date with b.
    const out = sorted(full, [
      { id: "a", birthDate: null, birthOrder: 2 },
      { id: "b", birthDate: "1980", birthOrder: 3 },
      { id: "c", birthDate: "1990", birthOrder: 1 },
    ])
    expect([...out].sort()).toEqual(["a", "b", "c"])
  })
})

describe("compareAge", () => {
  it("can't tell siblings born the same year without months", () => {
    expect(compareAge({ id: "a", birthDate: "1980" }, { id: "b", birthDate: "1980-05" }, true)).toBeNull()
  })

  it("uses birth order only for full siblings", () => {
    const a = { id: "a", birthDate: null, birthOrder: 1 }
    const b = { id: "b", birthDate: null, birthOrder: 2 }
    expect(compareAge(a, b, true)).toBeLessThan(0)
    expect(compareAge(a, b, false)).toBeNull()
  })
})

describe("childrenInOrder", () => {
  // Dad's children from two marriages: a and b with mom, c with mom2.
  const index = indexFamily(
    links([
      { parents: ["dad", "mom"], kids: ["a", "b"] },
      { parents: ["dad", "mom2"], kids: ["c"] },
    ]),
    [],
  )
  const order = (people: AgeFacts[]) =>
    childrenInOrder(
      index,
      people.map((p) => p.id),
      new Map(people.map((p) => [p.id, p])),
    )

  it("keeps a hand-set order across marriages, even against dates", () => {
    expect(
      order([
        { id: "a", birthDate: "1980", birthOrder: 2 },
        { id: "b", birthDate: "1982", birthOrder: 3 },
        { id: "c", birthDate: "1990", birthOrder: 1 },
      ]),
    ).toEqual(["c", "a", "b"])
  })

  it("keeps the hand order when a child without a birth order is added", () => {
    expect(
      order([
        { id: "a", birthDate: "1980", birthOrder: 2 },
        { id: "b", birthDate: "1982", birthOrder: 3 },
        { id: "c", birthDate: "1990", birthOrder: 1 },
        { id: "new", birthDate: null, birthOrder: null },
      ]),
    ).toEqual(["c", "a", "b", "new"])
  })

  it("never lists a younger full sibling before an older one", () => {
    // c before a by hand, a before b by date, b before c by date: the facts
    // loop, so the earliest date breaks it and a stays b's Kakak.
    expect(
      order([
        { id: "c", birthDate: "1990", birthOrder: 1 },
        { id: "a", birthDate: "1980", birthOrder: 2 },
        { id: "b", birthDate: "1982", birthOrder: null },
      ]),
    ).toEqual(["a", "b", "c"])
  })

  it("is eldest first when nobody has a birth order", () => {
    expect(
      order([
        { id: "c", birthDate: "1990" },
        { id: "a", birthDate: "1980" },
        { id: "b", birthDate: null },
      ]),
    ).toEqual(["a", "c", "b"])
  })
})
