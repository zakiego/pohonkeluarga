// How a viewer likes the tree drawn. Saved in their browser, so each person
// picks their own without changing the tree for anyone else.

export type TreeView = {
  // Generations drawn over and under the focus person. null draws them all.
  above: number | null
  below: number | null
  formerPartners: boolean
  kinLabels: boolean
  years: boolean
}

export const defaultTreeView: TreeView = {
  above: null,
  below: null,
  formerPartners: true,
  kinLabels: true,
  years: true,
}

// The steps the generation pickers offer, null for all of them.
export const generationSteps = [0, 1, 2, 3, null] as const

const isStep = (value: unknown): value is number | null =>
  value === null || (typeof value === "number" && (generationSteps as readonly (number | null)[]).includes(value))

// A saved view, read back with anything unknown or broken set to the default.
export function parseTreeView(raw: string | null): TreeView {
  let saved: Record<string, unknown> = {}
  try {
    const value: unknown = raw ? JSON.parse(raw) : {}
    if (value && typeof value === "object") saved = value as Record<string, unknown>
  } catch {
    return defaultTreeView
  }
  const flag = (key: "formerPartners" | "kinLabels" | "years") =>
    typeof saved[key] === "boolean" ? saved[key] : defaultTreeView[key]
  return {
    above: isStep(saved.above) ? saved.above : defaultTreeView.above,
    below: isStep(saved.below) ? saved.below : defaultTreeView.below,
    formerPartners: flag("formerPartners"),
    kinLabels: flag("kinLabels"),
    years: flag("years"),
  }
}

export const isDefaultTreeView = (view: TreeView) =>
  (Object.keys(defaultTreeView) as (keyof TreeView)[]).every((key) => view[key] === defaultTreeView[key])
