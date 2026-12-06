import { eldestFirstIds } from "@/lib/age"
import { pathDown } from "@/lib/branches"
import { childIds, isAncestor, partnerIds } from "@/lib/family"
import type { KinStep } from "@/lib/kinship"
import type { Family } from "./family"

export const CARD_W = 184
export const CARD_H = 60
export const PARTNER_GAP = 40
export const SIBLING_GAP = 24
export const ROW_GAP = 176
export const LABEL_GUTTER = 120

type Placed = { id: string; x: number; y: number; depth: number }
// `far` marks a parent link to someone drawn elsewhere on the canvas, like a
// cousin who married into another part of the branch.
type Line = { d: string; kind: string; far?: boolean }
type Knot = { x: number; y: number; ended: boolean }
// `drawn` holds "parent>child" for every parent link a line already shows.
type Sink = { placed: Placed[]; lines: Line[]; knots: Knot[]; drawn: Set<string> }
const newSink = (): Sink => ({ placed: [], lines: [], knots: [], drawn: new Set() })

// Smooth S-curve from a parent (or couple) down to a child. A line that
// starts inside its row (a couple's knot) first drops straight to `dropTo`,
// below the cards, so a wide fan never cuts across the parents' cards. A
// `stub` ends it with a straight drop, for a child whose partner arcs rise
// above their row, so the line comes down past the arcs, not across them.
// `bendAt` places the bend: 0.5 is halfway down the gap.
function curve(x1: number, y1: number, x2: number, y2: number, dropTo = y1, stub = 0, bendAt = 0.5): string {
  const top = Math.max(y1, dropTo)
  const end = y2 - stub
  const mid = top + (end - top) * bendAt
  const drop = top > y1 ? `V${top}` : ""
  return `M${x1} ${y1}${drop}C${x1} ${mid},${x2} ${mid},${x2} ${end}${stub ? `V${y2}` : ""}`
}

// How high a unit's partner arcs rise over its row: a third partner on
// sits past another card and its arc lifts 16px, 10px more per card.
const arcRise = (unit: { partners: string[] }) => (unit.partners.length >= 3 ? 16 + 10 * (unit.partners.length - 2) + 12 : 0)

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
  const sink = newSink()
  units.place(units.build(rootId, 0), LABEL_GUTTER, 0, sink)
  farLinks(family, sink)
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
    const sink = newSink()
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
  const sink = newSink()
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
  const stub = Math.max(0, ...kids.map(arcRise))
  kids.forEach((kid, i) => {
    const kind = (family.index.parentsOf.get(kid.id) ?? []).find((l) => l.parentId === father)?.kind ?? "biological"
    sink.lines.push({ d: curve((from + to) / 2, y + CARD_H / 2 + 10, landings[i]!, childY, y + CARD_H + 6, stub), kind })
    sink.drawn.add(`${father}>${kid.id}`)
    sink.drawn.add(`${mother}>${kid.id}`)
  })
  farLinks(family, sink)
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

// A child under a unit. `coParent` is their other parent in the row. A
// stepchild (`step`) is the partner's child from another relationship and
// hangs from the partner's card alone.
type Child = { unit: Unit; coParent: string | null; step?: boolean }

type Unit = {
  id: string
  partners: string[]
  // The cards in the row, left to right: the person and their partners.
  order: string[]
  children: Child[]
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

// Parent links no line shows yet, because the child sits somewhere else on
// the canvas: a cousin who married into another part of the branch, a
// grandchild a grandparent adopted, a sister who married a brother of the
// other side. Each gets a lighter line from the parent (or the parents'
// knot, when both sit side by side) to the child's own card, so no link is
// hidden.
function farLinks(family: Family, sink: Sink) {
  const at = new Map(sink.placed.map((p) => [p.id, p]))
  // Far lines bend lower in the gap than a family's own lines, which bend
  // halfway, so the two don't run on top of each other. Each further far
  // line from the same origin bends a little lower again.
  const fromOrigin = new Map<string, number>()
  const lane = (o: { x: number; y: number }) => {
    const key = `${o.x},${o.y}`
    const k = fromOrigin.get(key) ?? 0
    fromOrigin.set(key, k + 1)
    return Math.min(0.72 + 0.08 * k, 0.92)
  }
  for (const child of sink.placed) {
    const missing = (family.index.parentsOf.get(child.id) ?? []).filter(
      (l) => at.has(l.parentId) && !sink.drawn.has(`${l.parentId}>${child.id}`),
    )
    const done = new Set<string>()
    for (const link of missing) {
      if (done.has(link.parentId)) continue
      const parent = at.get(link.parentId)!
      const beside = missing.find((other) => {
        const o = at.get(other.parentId)!
        return other !== link && !done.has(other.parentId) && o.y === parent.y && Math.abs(o.x - parent.x) === CARD_W + PARTNER_GAP
      })
      done.add(link.parentId)
      let origin = { x: parent.x + CARD_W / 2, y: parent.y + CARD_H }
      if (beside) {
        done.add(beside.parentId)
        const o = at.get(beside.parentId)!
        origin = { x: (Math.min(o.x, parent.x) + Math.max(o.x, parent.x) + CARD_W) / 2, y: parent.y + CARD_H / 2 + 10 }
      }
      const x = child.x + CARD_W / 2
      const rowBottom = parent.y + CARD_H + 6
      const rows = Math.round((child.y - parent.y) / (CARD_H + ROW_GAP))
      const f = lane(origin)
      let d: string
      if (rows === 1) d = curve(origin.x, origin.y, x, child.y, rowBottom, 0, f)
      else if (rows > 1) {
        // Rows in between: drop through a gap between their cards, the one
        // nearest the child, instead of through someone's card.
        const between = sink.placed.filter((p) => p.y > parent.y && p.y < child.y)
        const k = corridor(between, x)
        const top = parent.y + CARD_H + ROW_GAP * f
        const bottom = child.y - ROW_GAP * (1 - f)
        const s1 = (rowBottom + top) / 2
        const s2 = (bottom + child.y) / 2
        d = `M${origin.x} ${origin.y}V${rowBottom}C${origin.x} ${s1},${k} ${s1},${k} ${top}V${bottom}C${k} ${s2},${x} ${s2},${x} ${child.y}`
      } else {
        // The child sits in the parent's row or above it: come up under
        // their card from below.
        d = `M${origin.x} ${origin.y}V${rowBottom}C${origin.x} ${rowBottom + ROW_GAP / 2},${x} ${child.y + CARD_H + ROW_GAP / 2},${x} ${child.y + CARD_H}`
      }
      sink.lines.push({ d, kind: link.kind, far: true })
      sink.drawn.add(`${link.parentId}>${child.id}`)
      if (beside) sink.drawn.add(`${beside.parentId}>${child.id}`)
    }
  }
}

// The x nearest `want` that no card in `cards` covers, with a little room
// on each side, so a line can run straight down past all of them. The gap
// between partners is blocked too: their line and heart sit there.
function corridor(cards: Placed[], want: number): number {
  const room = 8
  const coupled = (c: Placed) => cards.some((o) => o.y === c.y && o.x === c.x + CARD_W + PARTNER_GAP)
  const blocked = (x: number) =>
    cards.some((c) => x > c.x - room && x < c.x + CARD_W + (coupled(c) ? PARTNER_GAP : 0) + room)
  if (!blocked(want)) return want
  const candidates = cards.flatMap((c) => [c.x - room - 4, c.x + CARD_W + room + 4]).filter((x) => !blocked(x))
  return candidates.reduce((best, x) => (Math.abs(x - want) < Math.abs(best - want) ? x : best), candidates[0] ?? want)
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
    // A child adopted (or step-linked) by this person whose birth parent is
    // one of this person's descendants, like a grandson his grandmother
    // adopted, stays with his birth parents a generation down. The adoption
    // shows as a far link.
    const raisedHere = (c: string) => {
      const kind = (family.index.parentsOf.get(c) ?? []).find((l) => l.parentId === id)?.kind
      if (kind === "biological") return true
      return !(family.index.parentsOf.get(c) ?? []).some(
        (l) => l.kind === "biological" && l.parentId !== id && isAncestor(family.index, id, l.parentId),
      )
    }
    let kids = eldestFirstIds(
      family.index,
      (depth < maxDepth ? childIds(family.index, id) : []).filter((c) => free(c) && family.byId.has(c) && raisedHere(c)),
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
      // A co-parent from this person's own line (a son who adopted a child
      // together with his father) has their own place in the tree; the
      // shared child links to them with a far line instead.
      const ownLine = other !== undefined && (kids.includes(other) || isAncestor(family.index, id, other) || isAncestor(family.index, other, id))
      if (other && !hidden && !ownLine && !used.has(other) && family.byId.has(other)) {
        partners.push(other)
        used.add(other)
      }
    }
    kids.forEach((k) => used.add(k))
    // A spouse's children from another relationship are stepchildren here.
    // Only a marriage that still holds brings them in: a former spouse's
    // later children, or a late spouse's, aren't this person's family.
    const own = new Set(childIds(family.index, id))
    const stepKids: [string, string][] = []
    if (depth < maxDepth) {
      for (const p of partners) {
        const marriage = (family.index.partnersOf.get(id) ?? []).find((m) => m.personAId === p || m.personBId === p)
        if (!marriage || marriage.endReason) continue
        const theirs = (family.index.childrenOf.get(p) ?? [])
          .filter((l) => l.kind !== "step" && !own.has(l.childId) && !used.has(l.childId) && family.byId.has(l.childId))
          .map((l) => l.childId)
        for (const kid of eldestFirstIds(family.index, theirs, family.byId)) {
          used.add(kid)
          stepKids.push([kid, p])
        }
      }
    }
    const children: Child[] = kids.map((kid) => {
      used.delete(kid)
      return {
        unit: build(kid, depth + 1),
        coParent: otherParents(kid, id).find((p) => partners.includes(p)) ?? null,
      }
    })
    for (const [kid, p] of stepKids) {
      used.delete(kid)
      children.push({ unit: build(kid, depth + 1), coParent: p, step: true })
    }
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
    // Children sit in the order their lines start along the row, so no two
    // lines cross: a couple's children under the knot between them, a child
    // of this parent alone under their card, a stepchild or the child of a
    // partner further along under that partner's card. The sort is stable,
    // so each group stays eldest first.
    const self = order.indexOf(id)
    const slot = (c: Child) => {
      if (!c.coParent) return self
      const co = order.indexOf(c.coParent)
      return !c.step && Math.abs(co - self) === 1 ? (co + self) / 2 : co
    }
    children.sort((a, b) => slot(a) - slot(b))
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
    // Every line of one family bends in the same band, so lines that share
    // an origin never cross, even when one child needs a straight drop
    // past partner arcs.
    const stub = Math.max(0, ...childUnits.map(arcRise))
    unit.children.forEach(({ unit: child, coParent, step }, i) => {
      const own = xs.get(unit.id)!
      const co = coParent ? xs.get(coParent)! : null
      // Children of side-by-side partners hang from the gap between them.
      // Children of a partner further along, and stepchildren, hang from that
      // partner's card, so the line never comes out from under someone else.
      const origin =
        co === null
          ? { x: own + CARD_W / 2, y: y + CARD_H }
          : !step && apart(coParent!) === 1
            ? { x: (Math.min(own, co) + Math.max(own, co) + CARD_W) / 2, y: y + CARD_H / 2 + 10 }
            : { x: co + CARD_W / 2, y: y + CARD_H }
      const from = step ? coParent! : unit.id
      const kind = (family.index.parentsOf.get(child.id) ?? []).find((l) => l.parentId === from)?.kind ?? "biological"
      sink.lines.push({ d: curve(origin.x, origin.y, landings[i]!, childY, y + CARD_H + 6, stub), kind })
      if (!step) sink.drawn.add(`${unit.id}>${child.id}`)
      if (coParent) sink.drawn.add(`${coParent}>${child.id}`)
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

// Room between two columns of a connection where the line turns from going
// up to going down (or back), so the person at the turn can sit between them.
const TURN_GAP = 48
// Rows sit closer than in the full tree: with one card a row there's no fan
// of children to make room for, and a long line still fits a screen.
const CONNECTION_ROW_GAP = 88

// The line of people between two relatives, drawn on its own like a family
// chart: up the generations from the first person, across a partner, and down
// to the second. A run of steps the same way stacks in one column. A partner
// sits beside, and a turn starts a new column with the person at the turn
// centered over (or under) both, so a cousin reads as a peak through the
// shared grandparent. Columns only grow to the right, so cards never overlap.
// `steps` may stop short of `ids` (two people with no line between them):
// the rest sit beside each other with no line.
export function layoutConnection(family: Family, connection: { ids: string[]; steps: (KinStep | null)[] }) {
  const { ids, steps } = connection
  const rows: number[] = [0]
  const cols: number[] = [0]
  const gaps: number[] = [0]
  let row = 0
  let col = 0
  let heading: "u" | "d" | null = null
  for (let i = 1; i < ids.length; i++) {
    const step = steps[i - 1] ?? null
    if (step === "u" || step === "d") {
      if (heading && heading !== step) {
        col += 1
        gaps[col] = TURN_GAP
      }
      heading = step
      row += step === "u" ? -1 : 1
    } else {
      col += 1
      gaps[col] = step === "p" ? PARTNER_GAP : TURN_GAP
      heading = null
    }
    rows.push(row)
    cols.push(col)
  }
  const colX: number[] = []
  gaps.forEach((gap, i) => (colX[i] = i === 0 ? 0 : colX[i - 1]! + CARD_W + gap))
  const top = Math.min(...rows)
  const placed: Placed[] = ids.map((id, i) => {
    const before = steps[i - 1]
    const after = steps[i]
    // The person at a turn is the shared parent (or child) of both sides.
    const turn = (before === "u" && after === "d") || (before === "d" && after === "u")
    const x = turn ? (colX[cols[i]!]! + colX[cols[i]! + 1]!) / 2 : colX[cols[i]!]!
    const depth = rows[i]! - top
    return { id, x, y: depth * (CARD_H + CONNECTION_ROW_GAP), depth }
  })
  const sink = { lines: [] as Line[], knots: [] as Knot[] }
  for (let i = 0; i < steps.length && i + 1 < placed.length; i++) {
    const step = steps[i]
    const a = placed[i]!
    const b = placed[i + 1]!
    if (step === "u" || step === "d") {
      const [parent, child] = step === "u" ? [b, a] : [a, b]
      const kind = (family.index.parentsOf.get(child.id) ?? []).find((l) => l.parentId === parent.id)?.kind ?? "biological"
      sink.lines.push({ d: curve(parent.x + CARD_W / 2, parent.y + CARD_H, child.x + CARD_W / 2, child.y), kind })
    } else if (step === "p") {
      const [l, r] = a.x < b.x ? [a, b] : [b, a]
      const y = a.y + CARD_H / 2
      sink.lines.push({ d: `M${l.x + CARD_W} ${y}H${r.x}`, kind: "partner" })
      const link = (family.index.partnersOf.get(a.id) ?? []).find((p) => p.personAId === b.id || p.personBId === b.id)
      if (link) sink.knots.push({ x: (l.x + CARD_W + r.x) / 2, y, ended: link.endReason === "divorced" })
    }
  }
  const { lines, knots } = sink
  const depths = Math.max(...placed.map((p) => p.depth)) + 1
  const width = Math.max(...placed.map((p) => p.x + CARD_W))
  return { placed, lines, knots, depths, width, height: depths * (CARD_H + CONNECTION_ROW_GAP) - CONNECTION_ROW_GAP }
}
