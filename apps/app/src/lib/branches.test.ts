import { describe, expect, it } from "vitest"
import { bothSides, branchMembers, branchesAround, pathDown } from "./branches"
import { demoLinks, demoPartnerships } from "./demo-family"
import { indexFamily, type ParentLink, type Partnership } from "./family"

const summary = (index: ReturnType<typeof indexFamily>, focusId: string, above: number | null = null) =>
  branchesAround(index, focusId, above).map((b) => `${b.viaId}>${b.rootId}`)

describe("branches in the demo family", () => {
  const index = indexFamily(demoLinks, demoPartnerships)

  it("offers Budi his father's family and his wife's", () => {
    // Fatimah has no parents, so her branch is already inside Rahman's.
    expect(summary(index, "budi")).toEqual(["hasan>rahman", "sari>wahyu"])
  })

  it("offers Sari her own parents first, then her husband's family", () => {
    expect(summary(index, "sari")).toEqual(["wahyu>wahyu", "budi>rahman"])
  })

  it("keeps one branch for a couple at the top", () => {
    expect(summary(index, "rahman")).toEqual(["rahman>rahman"])
  })

  it("drops the own branch of someone who married in", () => {
    expect(summary(index, "agus")).toEqual(["rina>rahman"])
  })

  it("puts a step child and an adopted child in the branch", () => {
    const members = branchMembers(index, "rahman")
    expect(members.has("bagas")).toBe(true)
    expect(members.has("putri")).toBe(true)
    expect(members.has("nurul")).toBe(true)
    expect(members.has("wahyu")).toBe(false)
  })
})

// A father with no parents in the tree and a mother whose parents are: the
// family the canvas used to cut the mother's brother out of.
function family(links: [string, string, string?][], couples: [string, string][]) {
  const parentLinks: ParentLink[] = links.map(([parentId, childId, kind], i) => ({
    id: `l${i}`,
    parentId,
    childId,
    kind: kind ?? "biological",
  }))
  const partnerships: Partnership[] = couples.map(([personAId, personBId], i) => ({
    id: `m${i}`,
    personAId,
    personBId,
    startDate: null,
    endDate: null,
    endReason: null,
  }))
  return indexFamily(parentLinks, partnerships)
}

const mothersSide = family(
  [
    ["grandpa", "mom"],
    ["grandma", "mom"],
    ["grandpa", "uncle"],
    ["grandma", "uncle"],
    ["uncle", "cousin"],
    ["dad", "me"],
    ["mom", "me"],
    ["dad", "sister"],
    ["mom", "sister"],
    ["sister", "nephew"],
  ],
  [
    ["grandpa", "grandma"],
    ["dad", "mom"],
    ["uncle", "aunt"],
  ],
)

describe("branches when only one parent has parents", () => {
  it("shows the mother's family by default, uncle and cousin included", () => {
    const branches = branchesAround(mothersSide, "me")
    expect(branches.map((b) => b.rootId)).toEqual(["grandpa"])
    const members = branches[0]!.memberIds
    for (const id of ["uncle", "aunt", "cousin", "sister", "nephew", "dad"]) expect(members.has(id)).toBe(true)
  })

  it("shows the father his wife's family", () => {
    expect(summary(mothersSide, "dad")).toEqual(["mom>grandpa"])
  })
})

describe("branches when both parents have parents", () => {
  const index = family(
    [
      ["grandpa-f", "dad"],
      ["grandma-f", "dad"],
      ["grandpa-m", "mom"],
      ["grandma-m", "mom"],
      ["great-grandpa-a", "grandpa-f"],
      ["great-grandpa-b", "grandma-f"],
      ["dad", "me"],
      ["mom", "me"],
      ["in-law", "wife"],
    ],
    [
      ["grandpa-f", "grandma-f"],
      ["grandpa-m", "grandma-m"],
      ["dad", "mom"],
      ["me", "wife"],
    ],
  )

  it("lists every line up each parent, then the partner's family", () => {
    expect(summary(index, "me")).toEqual([
      "dad>great-grandpa-a",
      "dad>great-grandpa-b",
      "mom>grandpa-m",
      "wife>in-law",
    ])
  })

  it("keeps the first parent's line first", () => {
    expect(branchesAround(index, "me")[0]!.rootId).toBe("great-grandpa-a")
  })
})

it("gives a person alone in the tree their own branch", () => {
  const index = family([], [])
  expect(summary(index, "solo")).toEqual(["solo>solo"])
})

describe("branches with a cap on generations above", () => {
  const index = indexFamily(demoLinks, demoPartnerships)

  it("starts at the grandparents with two generations, uncles included", () => {
    // Fadhil's mother Rina is Hasan's daughter, and Hasan is Rahman's son.
    const branches = branchesAround(index, "fadhil", 2)
    expect(branches.map((b) => `${b.viaId}>${b.rootId}`)).toEqual(["rina>hasan"])
    expect(branches[0]!.memberIds.has("dimas")).toBe(true)
    expect(branches[0]!.memberIds.has("usman")).toBe(false)
    expect(summary(index, "fadhil", 3)).toEqual(["rina>rahman"])
  })

  it("starts at the parents with one generation, uncles left out", () => {
    const branches = branchesAround(index, "fadhil", 1)
    expect(branches.map((b) => b.rootId)).toEqual(["agus"])
    expect(branches[0]!.memberIds.has("budi")).toBe(false)
  })

  it("draws only the focus and below with zero", () => {
    expect(summary(index, "budi", 0)).toEqual(["budi>budi"])
  })

  it("lets a partner's side go up as far as the focus's own", () => {
    expect(summary(index, "budi", 1)).toEqual(["hasan>hasan", "sari>wahyu"])
  })
})

describe("both sides", () => {
  // Both parents have parents, and the mother is linked first.
  const index = family(
    [
      ["grandpa-m", "mom"],
      ["grandma-m", "mom"],
      ["grandpa-f", "dad"],
      ["grandma-f", "dad"],
      ["grandpa-f", "aunt"],
      ["grandpa-m", "uncle"],
      ["mom", "me"],
      ["dad", "me"],
    ],
    [
      ["grandpa-f", "grandma-f"],
      ["grandpa-m", "grandma-m"],
      ["dad", "mom"],
    ],
  )
  const genders: Record<string, string> = { dad: "male", mom: "female" }
  const sides = (idx: ReturnType<typeof family>, focusId: string, above: number | null = null) => {
    const pair = bothSides(idx, focusId, branchesAround(idx, focusId, above), (id) => genders[id])
    return pair && `${pair.left.viaId}>${pair.left.rootId} | ${pair.right.viaId}>${pair.right.rootId}`
  }

  it("pairs the father's branch on the left with the mother's on the right", () => {
    expect(sides(index, "me")).toBe("dad>grandpa-f | mom>grandpa-m")
  })

  it("keeps the link order when the genders aren't known", () => {
    const pair = bothSides(index, "me", branchesAround(index, "me"))
    expect(pair?.left.viaId).toBe("mom")
  })

  it("falls back to one branch when a parent has no parents of their own", () => {
    expect(sides(mothersSide, "me")).toBeNull()
  })

  it("falls back to one branch with only one parent recorded", () => {
    const single = family([["grandpa", "dad"], ["dad", "me"]], [])
    expect(sides(single, "me")).toBeNull()
  })

  it("falls back to one branch when the cap stops at the parents", () => {
    expect(sides(index, "me", 1)).toBeNull()
    expect(sides(index, "me", 2)).toBe("dad>grandpa-f | mom>grandpa-m")
  })

  it("doesn't count a step parent as a side", () => {
    const step = family(
      [
        ["grandpa-f", "dad"],
        ["grandpa-s", "stepmom"],
        ["dad", "me"],
        ["stepmom", "me", "step"],
      ],
      [["dad", "stepmom"]],
    )
    expect(sides(step, "me")).toBeNull()
  })

  it("falls back when the mother's line runs through the father's branch", () => {
    // The parents are cousins: the mother's father is the father's uncle.
    const cousins = family(
      [
        ["great-grandpa", "grandpa-f"],
        ["great-grandpa", "grandpa-m"],
        ["great-grandma-m", "grandma-m"],
        ["grandpa-f", "dad"],
        ["grandpa-m", "mom"],
        ["grandma-m", "mom"],
        ["dad", "me"],
        ["mom", "me"],
      ],
      [
        ["grandpa-m", "grandma-m"],
        ["dad", "mom"],
      ],
    )
    expect(branchesAround(cousins, "me").map((b) => b.rootId)).toEqual(["great-grandpa", "great-grandma-m"])
    expect(sides(cousins, "me")).toBeNull()
  })

  it("finds the way down from an ancestor", () => {
    expect(pathDown(index, "grandpa-f", "me")).toEqual(["grandpa-f", "dad", "me"])
    expect(pathDown(index, "grandpa-f", "uncle")).toEqual([])
  })
})
