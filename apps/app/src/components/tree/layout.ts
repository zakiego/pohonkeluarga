import { eldestFirstIds } from "@/lib/age"
import { pathDown } from "@/lib/branches"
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
type Sink = { placed: Placed[]; lines: Line[]; knots: Knot[] }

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
  const units = unitBuilder(family, focusId, formerPartners, maxDepth)
  const sink: Sink = { placed: [], lines: [], knots: [] }
  units.place(units.build(rootId, 0), LABEL_GUTTER, 0, sink)
  return finish(sink)
}

// The two sides of a family to draw together: the top of each branch, and
// the parent of the focus each one comes down to.
export type SidesToJoin = {
  left: { rootId: string; viaId: string }
  right: { rootId: string; viaId: string }
}

// The father's branch and the mother's side by side, joined at the parents.
// The left branch is laid out with the father last in every row on his way
// down, so he ends up at its right edge, and the right branch with the
// mother first, so she's at its left edge. The two sit as close as they can
// without overlapping, the parents' line runs between them, and the parents'
// shared children hang from its middle. Everyone is drawn once: whoever is in
// both branches stays where they're met first (the shared children, then the
// left side, then the right).
export function layoutBothSides(family: Family, sides: SidesToJoin, options: LayoutOptions = {}) {
  const { focusId, below = null, formerPartners = true } = options
  const father = sides.left.viaId
  const mother = sides.right.viaId
  const leftLine = pathDown(family.index, sides.left.rootId, father)
  const rightLine = pathDown(family.index, sides.right.rootId, mother)
  const single = () => layoutTree(family, sides.left.rootId, options)
  if (leftLine.length < 2 || rightLine.length < 2) return single()

  // The parents share a row, so the shorter line starts lower down.
  const coupleDepth = Math.max(leftLine.length, rightLine.length) - 1
  const leftDepth = coupleDepth - (leftLine.length - 1)
  const rightDepth = coupleDepth - (rightLine.length - 1)
  // The focus is one of the parents' children, so their row is known now.
  const maxDepth = below === null ? Infinity : coupleDepth + 1 + below
  const units = unitBuilder(family, focusId, formerPartners, maxDepth)

  units.used.add(father)
  units.used.add(mother)
  const shared = eldestFirstIds(
    family.index,
    childIds(family.index, father).filter((kid) => family.byId.has(kid) && units.otherParents(kid, father).includes(mother)),
    family.byId,
  )
  shared.forEach((kid) => units.used.add(kid))
  const kids = shared.map((kid) => {
    units.used.delete(kid)
    return units.build(kid, coupleDepth + 1)
  })

  leftLine.slice(0, -1).forEach((id, i) => units.lines.set(id, { child: leftLine[i + 1]!, last: true }))
  rightLine.slice(0, -1).forEach((id, i) => units.lines.set(id, { child: rightLine[i + 1]!, last: false }))
  units.anchors.set(father, "left")
  units.anchors.set(mother, "right")
  if (units.used.has(sides.left.rootId) || units.used.has(sides.right.rootId)) return single()
  const left = units.build(sides.left.rootId, leftDepth)
  const right = units.build(sides.right.rootId, rightDepth)
  // A parent the walk down never reached was already drawn somewhere else.
  if (units.anchors.size) return single()

  // Lay each piece out at zero first to see how far apart they need to sit.
  const trial = (draw: (sink: Sink) => void) => {
    const sink: Sink = { placed: [], lines: [], knots: [] }
    draw(sink)
    return sink.placed
  }
  const leftCards = trial((sink) => units.place(left, 0, leftDepth, sink))
  const kidCards = trial((sink) => units.placeRow(kids, 0, coupleDepth + 1, sink))
  const rightCards = trial((sink) => units.place(right, 0, rightDepth, sink))
  const fatherEnd = leftCards.find((p) => p.id === father)!.x + CARD_W
  const motherAt = rightCards.find((p) => p.id === mother)!.x
  const kidsMiddle = rowWidth(kids) / 2
  const middle = (rightShift: number) => (fatherEnd + motherAt + rightShift) / 2

  const lowestKids = clearance(leftCards, kidCards)
  let rightShift = Math.max(clearance(leftCards, rightCards), fatherEnd + PARTNER_GAP - motherAt)
  let kidsShift = Math.max(lowestKids, middle(rightShift) - kidsMiddle)
  // Kids pushed right by the left side pull the right side along, so the
  // parents' middle stays over them, and the right side clears them.
  rightShift = Math.max(rightShift, 2 * (kidsShift + kidsMiddle) - fatherEnd - motherAt, kidsShift + clearance(kidCards, rightCards))
  kidsShift = Math.min(Math.max(middle(rightShift) - kidsMiddle, lowestKids), rightShift - clearance(kidCards, rightCards))

  const minX = Math.min(...leftCards.map((p) => p.x), ...kidCards.map((p) => p.x + kidsShift), ...rightCards.map((p) => p.x + rightShift))
  const shift = LABEL_GUTTER - minX
  const sink: Sink = { placed: [], lines: [], knots: [] }
  units.place(left, shift, leftDepth, sink)
  const landings = units.placeRow(kids, shift + kidsShift, coupleDepth + 1, sink)
  units.place(right, shift + rightShift, rightDepth, sink)

  // The parents' line, and their children hanging from its middle.
  const y = coupleDepth * (CARD_H + ROW_GAP)
  const from = shift + fatherEnd
  const to = shift + motherAt + rightShift
  sink.lines.push({ d: `M${from} ${y + CARD_H / 2}H${to}`, kind: "partner" })
  const marriage = (family.index.partnersOf.get(father) ?? []).find((p) => p.personAId === mother || p.personBId === mother)
  if (marriage) sink.knots.push({ x: (from + to) / 2, y: y + CARD_H / 2, ended: marriage.endReason === "divorced" })
  const childY = y + CARD_H + ROW_GAP
  kids.forEach((kid, i) => {
    const kind = (family.index.parentsOf.get(kid.id) ?? []).find((l) => l.parentId === father)?.kind ?? "biological"
    sink.lines.push({ d: curve((from + to) / 2, y + CARD_H / 2 + 10, landings[i]!, childY), kind })
  })
  return finish(sink)
}

// How far right the cards in `right` must move to clear the cards in `left`
// on every row they share. -Infinity when they share no row.
function clearance(left: Placed[], right: Placed[]): number {
  const ends = new Map<number, number>()
  for (const p of left) ends.set(p.depth, Math.max(ends.get(p.depth) ?? -Infinity, p.x + CARD_W))
  let need = -Infinity
  for (const p of right) {
    const end = ends.get(p.depth)
    if (end !== undefined) need = Math.max(need, end + SIBLING_GAP - p.x)
  }
  return need
}

type Unit = {
  id: string
  partners: string[]
  // The cards in the row, left to right: the person and their partners.
  order: string[]
  children: { unit: Unit; coParent: string | null }[]
  width: number
}

const selfWidth = (unit: Unit) => CARD_W * (1 + unit.partners.length) + PARTNER_GAP * unit.partners.length
const rowWidth = (units: Unit[]) => units.reduce((sum, u) => sum + u.width, 0) + Math.max(0, units.length - 1) * SIBLING_GAP

// Where a parent's line lands on a unit placed at `left`. A person with one
// partner takes the line at the couple's middle. With two or more, the
// middle is another card or an arc, so the line lands on their own card.
function landing(unit: Unit, left: number): number {
  if (unit.partners.length < 2) return left + unit.width / 2
  const start = left + (unit.width - selfWidth(unit)) / 2
  return start + unit.order.indexOf(unit.id) * (CARD_W + PARTNER_GAP) + CARD_W / 2
}

function finish({ placed, lines, knots }: Sink) {
  const depths = Math.max(...placed.map((p) => p.depth)) + 1
  const width = Math.max(...placed.map((p) => p.x + CARD_W))
  return { placed, lines, knots, depths, width, height: depths * (CARD_H + ROW_GAP) - ROW_GAP }
}

// Builds units (a person, their partners, and their children's units) and
// places them. `used` keeps anyone from being drawn twice.
function unitBuilder(family: Family, focusId: string | undefined, formerPartners: boolean, maxDepth: number) {
  const used = new Set<string>()
  // The both sides view walks each line down to a parent: for each person on
  // the way, the child on the line and whether it goes last in the row.
  const lines = new Map<string, { child: string; last: boolean }>()
  // The parents that line ends at, not drawn yet, and the side their
  // partners go on, away from the other branch.
  const anchors = new Map<string, "left" | "right">()
  const anchorSide = new Map<string, "left" | "right">()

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
    const side = anchors.get(id)
    if (side) {
      anchors.delete(id)
      anchorSide.set(id, side)
    }
    const partners = partnerIds(family.index, id).filter(
      (p) => !used.has(p) && family.byId.has(p) && (formerPartners || p === focusId || !divorced(id, p)),
    )
    partners.forEach((p) => used.add(p))
    const line = lines.get(id)
    // A parent at the end of a line is held back for it, so only the line
    // itself can bring them in.
    const free = (c: string) => !used.has(c) || (line?.child === c && anchors.has(c))
    let kids = eldestFirstIds(
      family.index,
      (depth < maxDepth ? childIds(family.index, id) : []).filter((c) => free(c) && family.byId.has(c)),
      family.byId,
    )
    if (line && kids.includes(line.child)) {
      const rest = kids.filter((c) => c !== line.child)
      kids = line.last ? [...rest, line.child] : [line.child, ...rest]
    }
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
    // With two partners, one sits on each side so neither line crosses a card.
    // A parent the two branches join at keeps their partners on the outside.
    const anchored = anchorSide.get(id)
    const order =
      anchored === "left"
        ? [...partners, id]
        : anchored === "right"
          ? [id, ...partners]
          : partners.length >= 2
            ? [partners[0]!, id, ...partners.slice(1)]
            : [id, ...partners]
    // Children sit under the couple they come from, left to right in the
    // order the partners sit, so a line never crosses to the far side. A
    // child with only this parent goes under their own card. The sort is
    // stable, so each couple's children stay eldest first.
    const under = (c: { coParent: string | null }) => order.indexOf(c.coParent ?? id)
    children.sort((a, b) => under(a) - under(b))
    if (line) {
      const i = children.findIndex((c) => c.unit.id === line.child)
      if (i >= 0) {
        const [held] = children.splice(i, 1)
        if (line.last) children.push(held!)
        else children.unshift(held!)
      }
    }
    const unit: Unit = { id, partners, order, children, width: 0 }
    unit.width = Math.max(selfWidth(unit), rowWidth(children.map((c) => c.unit)))
    return unit
  }

  function place(unit: Unit, left: number, depth: number, sink: Sink) {
    const y = depth * (CARD_H + ROW_GAP)
    const start = left + (unit.width - selfWidth(unit)) / 2
    const xs = new Map<string, number>()
    const { order } = unit
    order.forEach((id, i) => {
      const x = start + i * (CARD_W + PARTNER_GAP)
      xs.set(id, x)
      sink.placed.push({ id, x, y, depth })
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
        sink.lines.push({ d: `M${l} ${y + CARD_H / 2}H${r}`, kind: "partner" })
        // A co-parent who isn't a partner gets the line but no heart.
        if (link) sink.knots.push({ x: (l + r) / 2, y: y + CARD_H / 2, ended })
      } else {
        // A third or fourth partner sits past another card. A straight line
        // would put the heart between two people who aren't partners, so the
        // link arcs over the cards in between, higher the further it reaches.
        const [from, to] = a < b ? [a + CARD_W * 0.75, b + CARD_W * 0.25] : [a + CARD_W * 0.25, b + CARD_W * 0.75]
        const lift = 16 + 10 * (apart(partner) - 2)
        const control = y - lift / 0.75
        sink.lines.push({ d: `M${from} ${y}C${from} ${control},${to} ${control},${to} ${y}`, kind: "partner" })
        if (link) sink.knots.push({ x: (from + to) / 2, y: y - lift, ended })
      }
    }
    const childUnits = unit.children.map((c) => c.unit)
    const landings = placeRow(childUnits, left + (unit.width - rowWidth(childUnits)) / 2, depth + 1, sink)
    const childY = y + CARD_H + ROW_GAP
    unit.children.forEach(({ unit: child, coParent }, i) => {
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
      sink.lines.push({ d: curve(origin.x, origin.y, landings[i]!, childY), kind })
    })
  }

  // Units side by side from `left`. Returns where each one takes its line.
  function placeRow(units: Unit[], left: number, depth: number, sink: Sink): number[] {
    let cursor = left
    return units.map((unit) => {
      const at = landing(unit, cursor)
      place(unit, cursor, depth, sink)
      cursor += unit.width + SIBLING_GAP
      return at
    })
  }

  return { used, lines, anchors, otherParents, build, place, placeRow }
}
