// The tree as the web canvas draws it, laid out and labeled, for clients that
// draw it themselves (the desktop app). It runs the same code as the canvas:
// the focus, the branch, the both sides view, the layout and the kinship
// labels, so the desktop shows the same tree.
import { buildFamily } from "@/components/tree/family"
import { CARD_H, CARD_W, ROW_GAP, layoutBothSides, layoutTree } from "@/components/tree/layout"
import { locales, translate, type Locale, type MessageKey } from "@/i18n/format"
import { BOTH_SIDES, bothSides, branchesAround } from "@/lib/branches"
import { parentIds } from "@/lib/family"
import { kinshipFrom, kinshipKey } from "@/lib/kinship"
import { cardNickname, displayName, initials, lifespan, personHue, type PersonView } from "@/lib/person"
import type { readTree } from "./people"

type TreeData = Awaited<ReturnType<typeof readTree>>

export type TreeViewOptions = {
  focusId?: string
  // A branch's top person, or "both". Unset picks what the web opens on.
  branch?: string
  formerPartners?: boolean
}

export function treeView(data: TreeData, options: TreeViewOptions = {}) {
  const family = buildFamily(data.people as PersonView[], data.links, data.partnerships)
  const focusId =
    (options.focusId && family.byId.has(options.focusId) ? options.focusId : null) ??
    (data.tree.rootPersonId && family.byId.has(data.tree.rootPersonId) ? data.tree.rootPersonId : null) ??
    family.people[0]?.id ??
    null
  const base = { tree: data.tree, role: data.role, people: family.people.length, card: { width: CARD_W, height: CARD_H, rowGap: ROW_GAP } }
  if (!focusId) {
    return { ...base, focus_id: null, branch: null, branches: [], width: 0, height: 0, depths: 0, cards: [], lines: [], knots: [] }
  }

  // The same choice as the tree page: both sides when there are two, unless a
  // single branch is asked for.
  const branches = branchesAround(family.index, focusId, null)
  const both = bothSides(family.index, focusId, branches, (id) => family.byId.get(id)?.gender)
  const picked = branches.find((b) => b.rootId === options.branch)?.rootId
  const showBoth = both !== null && (options.branch === BOTH_SIDES || !picked)
  const rootId = picked ?? branches[0]?.rootId ?? focusId
  const layoutOptions = { focusId, below: null, formerPartners: options.formerPartners ?? true }
  const layout =
    showBoth && both
      ? layoutBothSides(
          family,
          { left: { rootId: both.left.rootId, viaId: both.left.viaId }, right: { rootId: both.right.rootId, viaId: both.right.viaId } },
          layoutOptions,
        )
      : layoutTree(family, rootId, layoutOptions)

  const kin = kinshipFrom(family.index, family.people, focusId)
  const nameOf = (id: string) => {
    const p = family.byId.get(id)
    return p ? displayName(p) : null
  }
  // A message in every locale, for clients that pick theirs.
  const inLocales = (key: MessageKey, params?: (locale: Locale) => Record<string, string | number>) =>
    Object.fromEntries(locales.map((l) => [l, translate(l, key, params?.(l))])) as Record<Locale, string>

  // The names of the branches, as the web's View menu says them (branch-items.ts).
  const side = (viaId: string, l: Locale) => {
    if (viaId === focusId) return translate(l, "tree.ownBranch")
    const via = family.byId.get(viaId)!
    const ended = (family.index.partnersOf.get(focusId) ?? []).some(
      (p) => (p.personAId === viaId || p.personBId === viaId) && p.endReason === "divorced",
    )
    const kind = parentIds(family.index, focusId).includes(viaId) ? "parent" : ended ? "former_partner" : "partner"
    return translate(l, "tree.sideOf", { relation: translate(l, kinshipKey(kind, via.gender)) })
  }
  const unknown = (l: Locale) => translate(l, "person.unnamed")
  const branchItems = [
    ...(both ? [{ id: BOTH_SIDES, label: inLocales("tree.bothSides"), hint: inLocales("tree.bothSidesHint") }] : []),
    ...branches.map((branch) => {
      const label = Object.fromEntries(
        locales.map((l) => {
          const mine = side(branch.viaId, l)
          const twins = branches.filter((b) => side(b.viaId, l) === mine)
          return [l, twins.some((b) => b.viaId !== branch.viaId) ? `${mine} · ${nameOf(branch.viaId) ?? unknown(l)}` : mine]
        }),
      ) as Record<Locale, string>
      return { id: branch.rootId, label, hint: inLocales("tree.from", (l) => ({ name: nameOf(branch.rootId) ?? unknown(l) })) }
    }),
  ]
  return {
    ...base,
    focus_id: focusId,
    branch: showBoth ? BOTH_SIDES : rootId,
    branches: branchItems,
    width: layout.width,
    height: layout.height,
    depths: layout.depths,
    cards: layout.placed.map(({ id, x, y, depth }) => {
      const p = family.byId.get(id)!
      const k = kin.get(id)
      const name = displayName(p)
      return {
        id,
        x,
        y,
        depth,
        // Null for someone with no name and no nickname: the card says unknown.
        name,
        nickname: cardNickname(p),
        initials: name ? initials(name) : "?",
        hue: personHue(id),
        gender: p.gender,
        deceased: p.deceased,
        lifespan: lifespan(p),
        relation:
          k && k !== "self" ? { en: translate("en", kinshipKey(k, p.gender)), id: translate("id", kinshipKey(k, p.gender)) } : null,
      }
    }),
    lines: layout.lines,
    knots: layout.knots,
  }
}
