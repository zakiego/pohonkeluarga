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

// The view as URL search params, so a reload or a shared link draws the tree
// the same way. Only settings that differ from the default are written; the
// rest come from the viewer's saved view. "all" stands for null.
export type TreeViewSearch = {
  above?: number | "all"
  below?: number | "all"
  formerPartners?: boolean
  kinLabels?: boolean
  years?: boolean
}

const viewKeys = Object.keys(defaultTreeView) as (keyof TreeView)[]

// The view settings a URL holds, with anything unknown or broken left out.
export function viewFromSearch(search: Record<string, unknown>): Partial<TreeView> {
  const view: Partial<TreeView> = {}
  for (const key of ["above", "below"] as const) {
    const value = search[key] === "all" ? null : search[key]
    if (isStep(value)) view[key] = value
  }
  for (const key of ["formerPartners", "kinLabels", "years"] as const) {
    if (typeof search[key] === "boolean") view[key] = search[key]
  }
  return view
}

// Every view key, set where the view differs from the default and undefined
// where it doesn't, so merging it into the search clears the defaults.
export function viewToSearch(view: TreeView): TreeViewSearch {
  const search: Record<string, unknown> = {}
  for (const key of viewKeys) {
    const value = view[key]
    search[key] = value === defaultTreeView[key] ? undefined : value === null ? "all" : value
  }
  return search as TreeViewSearch
}
