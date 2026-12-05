import { useT } from "@/i18n/context"
import type { Branch } from "@/lib/branches"
import { parentIds } from "@/lib/family"
import { kinshipKey } from "@/lib/kinship"
import { shortName } from "@/lib/person"
import type { Family } from "./family"

export type BranchItem = { value: string; label: string }

// A name for each branch the focus person belongs to: Father's side,
// Mother's side, Wife's side.
export function useBranchItems(family: Family, focusId: string, branches: Branch[]): BranchItem[] {
  const { t } = useT()
  const side = (viaId: string) => {
    if (viaId === focusId) return t("tree.ownBranch")
    const via = family.byId.get(viaId)!
    const ended = (family.index.partnersOf.get(focusId) ?? []).some(
      (p) => (p.personAId === viaId || p.personBId === viaId) && p.endReason === "divorced",
    )
    const kind = parentIds(family.index, focusId).includes(viaId) ? "parent" : ended ? "former_partner" : "partner"
    return t("tree.sideOf", { relation: t(kinshipKey(kind, via.gender)) })
  }
  const sides = branches.map((b) => side(b.viaId))
  // Two fathers (birth and adoptive) get the parent's name to tell them
  // apart, and two lines up one parent get the name of the person on top.
  return branches.map((branch, i) => {
    const twins = branches.filter((_, j) => sides[j] === sides[i])
    const viaTwins = twins.some((b) => b.viaId !== branch.viaId)
    const extra = viaTwins || twins.length > 1 ? shortName(family.byId.get(viaTwins ? branch.viaId : branch.rootId)!) : null
    return { value: branch.rootId, label: extra ? `${sides[i]} · ${extra}` : sides[i]! }
  })
}
