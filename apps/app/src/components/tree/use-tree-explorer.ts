import { useMemo } from "react"
import { useBranchItems } from "@/components/tree/branch-items"
import type { Family } from "@/components/tree/family"
import { useTreeView } from "@/components/tree/view-settings"
import { BOTH_SIDES, bothSides, branchesAround } from "@/lib/branches"
import { cameraFromSearch, type Camera } from "@/lib/tree-camera"
import { defaultTreeView, viewFromSearch, viewToSearch, type TreeView, type TreeViewSearch } from "@/lib/tree-view"

// What the viewer picked, kept in the URL so a reload or a shared link opens
// the tree the same way. `focus` is the person in the middle, `branch` the
// side of the family by its top person, and `person` whose details are open
// (centered on them when there's no `focus`, so a link can point at someone).
// View settings that differ from the default ride along too, and so does
// where the canvas is looking (x, y and zoom).
export type TreeSearch = { focus?: string; branch?: string; person?: string } & TreeViewSearch & Partial<Camera>

// Drops keys set to undefined, so a cleared choice leaves the URL.
export const compact = <T extends object>(search: T): T =>
  Object.fromEntries(Object.entries(search).filter(([, value]) => value !== undefined)) as T

export const validateTreeSearch = (search: Record<string, unknown>): TreeSearch =>
  compact({
    ...(typeof search.focus === "string" && { focus: search.focus }),
    ...(typeof search.branch === "string" && { branch: search.branch }),
    ...(typeof search.person === "string" && { person: search.person }),
    ...viewToSearch({ ...defaultTreeView, ...viewFromSearch(search) }),
    ...cameraFromSearch(search),
  })

// Who's in the middle, which side of the family shows, whose details are open
// and how the tree is drawn, all read from and written to the URL. Shared by
// the member's tree page and the read-only shared page.
export function useTreeExplorer(
  family: Family,
  rootPersonId: string | null,
  search: TreeSearch,
  setSearch: (patch: Partial<TreeSearch>) => void,
) {
  const focusChoice = search.focus ?? search.person ?? null
  const focusId =
    (focusChoice && family.byId.has(focusChoice) ? focusChoice : null) ??
    (rootPersonId && family.byId.has(rootPersonId) ? rootPersonId : null) ??
    family.people[0]?.id ??
    null
  // The viewer's saved view, with what the URL holds on top.
  const [savedView, saveView, viewLoaded] = useTreeView()
  const view = useMemo(() => ({ ...savedView, ...viewFromSearch(search) }), [savedView, search])
  const setView = (next: TreeView) => {
    saveView(next)
    setSearch(viewToSearch(next))
  }
  const branches = useMemo(
    () => (focusId ? branchesAround(family.index, focusId, view.above) : []),
    [family, focusId, view.above],
  )
  const both = useMemo(
    () => (focusId ? bothSides(family.index, focusId, branches, (id) => family.byId.get(id)?.gender) : null),
    [family, focusId, branches],
  )
  // A branch picked for someone else stays when the new focus is in it too,
  // so moving from a person to their sibling keeps the same side. Both sides
  // opens by default when there are two: the focus belongs to each side as
  // much as the other, and the single sides stay one tap away.
  const picked = branches.find((b) => b.rootId === search.branch)?.rootId
  const showBoth = both !== null && (search.branch === BOTH_SIDES || !picked)
  const rootId = picked ?? branches[0]?.rootId ?? focusId
  const branch = showBoth ? BOTH_SIDES : rootId
  const sides = useMemo(
    () =>
      showBoth && both
        ? {
            left: { rootId: both.left.rootId, viaId: both.left.viaId },
            right: { rootId: both.right.rootId, viaId: both.right.viaId },
          }
        : null,
    [showBoth, both],
  )
  const branchItems = useBranchItems(family, focusId ?? "", branches, both)
  // The focus goes in with the branch, so a reload doesn't fall back to the
  // tree's opening person, whose sides differ.
  const pickBranch = (branch: string) => setSearch({ branch, focus: focusId ?? undefined })
  const selected = search.person ?? null
  const camera = useMemo(() => cameraFromSearch(search), [search])
  // Opens or closes someone's details. The focus is pinned too: with no
  // `focus`, `person` would also move the middle of the tree.
  const setSelected = (id: string | null) => setSearch({ person: id ?? undefined, focus: focusId ?? undefined })
  // Moves the point of view to this person: the canvas centers on them and
  // kinship labels read from them.
  function centerOn(id: string) {
    // A side picked for the last person isn't this person's choice. It can
    // still match one of their sides (a husband reaches his wife's family), so
    // drop it and open their own family first.
    // The canvas glides to them and reports its new spot, so the old one goes.
    setSearch({ focus: id, branch: undefined, person: undefined, x: undefined, y: undefined, zoom: undefined })
  }
  return {
    focusId,
    rootId,
    sides,
    branch,
    branchItems,
    pickBranch,
    view,
    setView,
    viewLoaded,
    selected,
    setSelected,
    camera,
    centerOn,
  }
}
