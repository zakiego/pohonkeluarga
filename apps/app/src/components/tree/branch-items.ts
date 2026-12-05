import { usePersonName } from "@/components/person-name"
import { useT } from "@/i18n/context"
import { BOTH_SIDES, type Branch, type BothSides } from "@/lib/branches"
import { parentIds } from "@/lib/family"
import { kinshipKey } from "@/lib/kinship"
import type { Family } from "./family"

export type BranchItem = {
  value: string
  // The side, like "Father's side". Two fathers (birth and adoptive) get the
  // parent's name added.
  label: string
  // The person at the top of the branch.
  top: string
  // The label, plus the top person's name when one parent has two lines up.
  short: string
  // A line under the label that says what the choice shows.
  hint?: string
}

// A name for each branch the focus person belongs to: Father's side,
// Mother's side, Wife's side. Both sides comes first when there is one.
export function useBranchItems(family: Family, focusId: string, branches: Branch[], both: BothSides | null): BranchItem[] {
  const { t } = useT()
  const nameOf = usePersonName()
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
  const name = (id: string) => nameOf(family.byId.get(id)!)
  const bothItem: BranchItem[] = both
    ? [{ value: BOTH_SIDES, label: t("tree.bothSides"), top: "", short: t("tree.bothSides"), hint: t("tree.bothSidesHint") }]
    : []
  return [...bothItem, ...branches.map((branch, i) => {
    const twins = branches.filter((_, j) => sides[j] === sides[i])
    const label = twins.some((b) => b.viaId !== branch.viaId) ? `${sides[i]} · ${name(branch.viaId)}` : sides[i]!
    const top = name(branch.rootId)
    const lines = twins.filter((b) => b.viaId === branch.viaId).length
    return { value: branch.rootId, label, top, short: lines > 1 ? `${label} · ${top}` : label }
  })]
}
