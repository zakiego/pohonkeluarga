import { eldestFirstIds } from "@/lib/age"
import { childIds, partnerIds } from "@/lib/family"
import type { Family } from "./family"

export const CARD_W = 184
export const CARD_H = 60
export const PARTNER_GAP = 40
export const SIBLING_GAP = 24
export const ROW_GAP = 88
export const LABEL_GUTTER = 120

type Placed = { id: string; x: number; y: number; depth: number }
type Line = { d: string; kind: string }
type Knot = { x: number; y: number; ended: boolean }

// Smooth S-curve from a parent (or couple) down to a child.
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const mid = (y1 + y2) / 2
  return `M${x1} ${y1}C${x1} ${mid},${x2} ${mid},${x2} ${y2}`
}

export type LayoutOptions = {
  focusId?: string
  // How many generations below the focus person to draw. null draws them all.
  below?: number | null
  // Whether divorced partners sit beside the person. The focus is always drawn.
  formerPartners?: boolean
}

// A descendant layout: each person with their partners is one unit, centered
// over the units of their children.
export function layoutTree(family: Family, rootId: string, options: LayoutOptions = {}) {
  const { focusId, below = null, formerPartners = true } = options
  if (below !== null && focusId) {
    // The cut depends on which row the focus lands in, so lay out once to find it.
    const focus = layoutDown(family, rootId, focusId, formerPartners, Infinity).placed.find((p) => p.id === focusId)
    if (focus) return layoutDown(family, rootId, focusId, formerPartners, focus.depth + below)
  }
  return layoutDown(family, rootId, focusId, formerPartners, Infinity)
}

function layoutDown(family: Family, rootId: string, focusId: string | undefined, formerPartners: boolean, maxDepth: number) {
  const placed: Placed[] = []
  const lines: Line[] = []
  const knots: Knot[] = []
  const used = new Set<string>()

  type Unit = { id: string; partners: string[]; children: { unit: Unit; coParent: string | null }[]; width: number }

  const divorced = (a: string, b: string) =>
    (family.index.partnersOf.get(a) ?? []).some(
      (p) => (p.personAId === b || p.personBId === b) && p.endReason === "divorced",
    )

  // A child's other parents, biological first, then adopted. Step parents
  // aren't co-parents: their line comes through the marriage.
  const otherParents = (kid: string, id: string) =>
    (family.index.parentsOf.get(kid) ?? [])
      .filter((l) => l.parentId !== id && l.kind !== "step")
      .sort((a, b) => Number(a.kind !== "biological") - Number(b.kind !== "biological"))
      .map((l) => l.parentId)

  function build(id: string, depth: number): Unit {
    used.add(id)
    const partners = partnerIds(family.index, id).filter(
      (p) => !used.has(p) && family.byId.has(p) && (formerPartners || p === focusId || !divorced(id, p)),
    )
    partners.forEach((p) => used.add(p))
    const kids = eldestFirstIds(
      family.index,
      (depth < maxDepth ? childIds(family.index, id) : []).filter((c) => !used.has(c) && family.byId.has(c)),
      family.byId,
    )
    // A child's other parent who was never recorded as a partner (parents who
    // didn't marry, or a marriage nobody added yet) still stands beside this
    // parent, so the child's second line has somewhere to come from.
    for (const kid of kids) {
      const others = otherParents(kid, id)
      // A partner already raising this child (an adoptive or remarried
      // parent) keeps the line, so birth parents elsewhere stay where they are.
      if (others.some((p) => partners.includes(p))) continue
      const other = others[0]
      // A hidden former partner stays hidden as a co-parent too.
      const hidden = other !== undefined && !formerPartners && other !== focusId && divorced(id, other)
      if (other && !hidden && !used.has(other) && family.byId.has(other)) {
        partners.push(other)
        used.add(other)
      }
    }
    kids.forEach((k) => used.add(k))
    const children = kids.map((kid) => {
      used.delete(kid)
      return {
        unit: build(kid, depth + 1),
        coParent: otherParents(kid, id).find((p) => partners.includes(p)) ?? null,
      }
    })
    const self = CARD_W * (1 + partners.length) + PARTNER_GAP * partners.length
    const childWidth =
      children.reduce((sum, c) => sum + c.unit.width, 0) + Math.max(0, children.length - 1) * SIBLING_GAP
    return { id, partners, children, width: Math.max(self, childWidth) }
  }

  function place(unit: Unit, left: number, depth: number) {
    const y = depth * (CARD_H + ROW_GAP)
    const self = CARD_W * (1 + unit.partners.length) + PARTNER_GAP * unit.partners.length
    const start = left + (unit.width - self) / 2
    const xs = new Map<string, number>()
    // With two partners, one sits on each side so neither line crosses a card.
    const order =
      unit.partners.length >= 2 ? [unit.partners[0]!, unit.id, ...unit.partners.slice(1)] : [unit.id, ...unit.partners]
    order.forEach((id, i) => {
      const x = start + i * (CARD_W + PARTNER_GAP)
      xs.set(id, x)
      placed.push({ id, x, y, depth })
    })
    // How many cards apart two people sit: 1 means side by side.
    const apart = (other: string) => Math.abs(order.indexOf(other) - order.indexOf(unit.id))
    for (const partner of unit.partners) {
      const a = xs.get(unit.id)!
      const b = xs.get(partner)!
      const link = (family.index.partnersOf.get(unit.id) ?? []).find(
        (p) => p.personAId === partner || p.personBId === partner,
      )
      const ended = link?.endReason === "divorced"
      if (apart(partner) === 1) {
        const [l, r] = a < b ? [a + CARD_W, b] : [b + CARD_W, a]
        lines.push({ d: `M${l} ${y + CARD_H / 2}H${r}`, kind: "partner" })
        // A co-parent who isn't a partner gets the line but no heart.
        if (link) knots.push({ x: (l + r) / 2, y: y + CARD_H / 2, ended })
      } else {
        // A third or fourth partner sits past another card. A straight line
        // would put the heart between two people who aren't partners, so the
        // link arcs over the cards in between, higher the further it reaches.
        const [from, to] = a < b ? [a + CARD_W * 0.75, b + CARD_W * 0.25] : [a + CARD_W * 0.25, b + CARD_W * 0.75]
        const lift = 16 + 10 * (apart(partner) - 2)
        const control = y - lift / 0.75
        lines.push({ d: `M${from} ${y}C${from} ${control},${to} ${control},${to} ${y}`, kind: "partner" })
        if (link) knots.push({ x: (from + to) / 2, y: y - lift, ended })
      }
    }
    const childWidth =
      unit.children.reduce((s, c) => s + c.unit.width, 0) + Math.max(0, unit.children.length - 1) * SIBLING_GAP
    let cursor = left + (unit.width - childWidth) / 2
    const childY = y + CARD_H + ROW_GAP
    for (const { unit: child, coParent } of unit.children) {
      // A child with one partner takes the line at the couple's middle. With
      // two or more, the middle is another card or an arc, so the line lands
      // on the child's own card, which sits second in their row.
      const childSelf = CARD_W * (1 + child.partners.length) + PARTNER_GAP * child.partners.length
      const childX =
        child.partners.length >= 2
          ? cursor + (child.width - childSelf) / 2 + CARD_W + PARTNER_GAP + CARD_W / 2
          : cursor + child.width / 2
      const own = xs.get(unit.id)!
      const co = coParent ? xs.get(coParent)! : null
      // Children of side-by-side partners hang from the gap between them.
      // Children of a partner further along hang from that partner's card,
      // so the line never comes out from under someone else.
      const origin =
        co === null
          ? { x: own + CARD_W / 2, y: y + CARD_H }
          : apart(coParent!) === 1
            ? { x: (Math.min(own, co) + Math.max(own, co) + CARD_W) / 2, y: y + CARD_H / 2 + 10 }
            : { x: co + CARD_W / 2, y: y + CARD_H }
      const kind = (family.index.parentsOf.get(child.id) ?? []).find((l) => l.parentId === unit.id)?.kind ?? "biological"
      lines.push({ d: curve(origin.x, origin.y, childX, childY), kind })
      place(child, cursor, depth + 1)
      cursor += child.width + SIBLING_GAP
    }
  }

  const root = build(rootId, 0)
  place(root, LABEL_GUTTER, 0)
  const depths = Math.max(...placed.map((p) => p.depth)) + 1
  return { placed, lines, knots, depths, width: root.width + LABEL_GUTTER, height: depths * (CARD_H + ROW_GAP) - ROW_GAP }
}

