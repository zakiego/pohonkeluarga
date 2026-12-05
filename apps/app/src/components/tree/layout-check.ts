// Geometry checks for a laid-out tree, used by the layout tests to measure
// how readable a layout is: cards that overlap, lines that run through a
// card, lines that cross, and family links the canvas doesn't show.
import type { Family } from "./family"
import { CARD_H, CARD_W } from "./layout"

type Placed = { id: string; x: number; y: number; depth: number }
type Line = { d: string; kind: string }
type Layout = { placed: Placed[]; lines: Line[] }
type Point = { x: number; y: number }

// A path as a polyline. The layout only writes M, H, V and C commands.
export function polyline(d: string, steps = 24): Point[] {
  const nums = (s: string) => s.trim().split(/[\s,]+/).filter(Boolean).map(Number)
  const points: Point[] = []
  let at: Point = { x: 0, y: 0 }
  for (const [, cmd, args] of d.matchAll(/([MHVC])([^MHVC]*)/g)) {
    const n = nums(args!)
    if (cmd === "M") {
      at = { x: n[0]!, y: n[1]! }
      points.push(at)
    } else if (cmd === "H") {
      at = { x: n[0]!, y: at.y }
      points.push(at)
    } else if (cmd === "V") {
      at = { x: at.x, y: n[0]! }
      points.push(at)
    } else {
      const [x1, y1, x2, y2, x, y] = n as [number, number, number, number, number, number]
      const p0 = at
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        const u = 1 - t
        points.push({
          x: u * u * u * p0.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
          y: u * u * u * p0.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
        })
      }
      at = { x, y }
    }
  }
  return points
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const cross = (o: Point, p: Point, q: Point) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x)
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  return d1 * d2 < 0 && d3 * d4 < 0
}

const near = (p: Point, q: Point, r = 3) => Math.abs(p.x - q.x) < r && Math.abs(p.y - q.y) < r

export type LayoutReport = {
  duplicates: string[]
  overlaps: [string, string][]
  // A line that runs through a card it doesn't start or end on.
  throughCards: { line: number; card: string }[]
  // Two lines that cross away from a shared end.
  crossings: [number, number][]
  // A parent and child both on the canvas with no line between them.
  hiddenLinks: { parentId: string; childId: string }[]
}

export function checkLayout(family: Family, layout: Layout): LayoutReport {
  const { placed, lines } = layout
  const seen = new Set<string>()
  const duplicates = placed.filter((p) => (seen.has(p.id) ? true : (seen.add(p.id), false))).map((p) => p.id)

  const overlaps: [string, string][] = []
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]!
      const b = placed[j]!
      if (a.y === b.y && Math.abs(a.x - b.x) < CARD_W) overlaps.push([a.id, b.id])
    }

  const paths = lines.map((l) => polyline(l.d))
  const inset = 4
  const inside = (p: Point, c: Placed) =>
    p.x > c.x + inset && p.x < c.x + CARD_W - inset && p.y > c.y + inset && p.y < c.y + CARD_H - inset
  const throughCards: { line: number; card: string }[] = []
  paths.forEach((pts, i) => {
    for (const card of placed) {
      // A line may start or end on a card's edge; only its middle counts.
      if (pts.slice(1, -1).some((p) => inside(p, card))) throughCards.push({ line: i, card: card.id })
    }
  })

  const crossings: [number, number][] = []
  for (let i = 0; i < paths.length; i++)
    for (let j = i + 1; j < paths.length; j++) {
      const a = paths[i]!
      const b = paths[j]!
      let hit = false
      for (let s = 0; s < a.length - 1 && !hit; s++)
        for (let t = 0; t < b.length - 1 && !hit; t++) {
          const [p, q, r, u] = [a[s]!, a[s + 1]!, b[t]!, b[t + 1]!]
          if (near(p, r) || near(p, u) || near(q, r) || near(q, u)) continue
          if (segmentsCross(p, q, r, u)) hit = true
        }
      if (hit) crossings.push([i, j])
    }

  // Every parent link between two drawn people should end on the child's
  // card with a line that starts at or beside the parent's card.
  const at = new Map(placed.map((p) => [p.id, p]))
  const hiddenLinks: { parentId: string; childId: string }[] = []
  for (const [childId, links] of family.index.parentsOf) {
    const child = at.get(childId)
    if (!child) continue
    for (const link of links) {
      const parent = at.get(link.parentId)
      if (!parent) continue
      // The child's other parents who are this parent's partners: a line
      // from their card, or from the line joining the two, shows both links.
      const coParents = links
        .filter((l) => l !== link && (family.index.partnersOf.get(link.parentId) ?? []).some((m) => m.personAId === l.parentId || m.personBId === l.parentId))
        .map((l) => at.get(l.parentId))
        .filter((p): p is Placed => p !== undefined)
      const shown = paths.some((pts) => {
        const start = pts[0]!
        const end = pts[pts.length - 1]!
        const onCard = (c: Placed) => start.y >= c.y && start.y <= c.y + CARD_H + 1 && start.x >= c.x - 50 && start.x <= c.x + CARD_W + 50
        const between = (c: Placed) =>
          c.y === parent.y && start.y >= c.y && start.y <= c.y + CARD_H && start.x >= Math.min(c.x, parent.x) && start.x <= Math.max(c.x, parent.x) + CARD_W
        if (coParents.some((c) => onCard(c) || between(c))) {
          const endsOnChildCouple = Math.abs(end.y - child.y) < 2 && end.x >= child.x - 50 && end.x <= child.x + CARD_W + 50
          if (endsOnChildCouple) return true
        }
        // On the child's card, or in the gap beside it where a couple takes
        // its line.
        const endsOnChild =
          (Math.abs(end.y - child.y) < 2 || Math.abs(end.y - child.y - CARD_H) < 2) && end.x >= child.x - 50 && end.x <= child.x + CARD_W + 50
        // From the parent's card, or from the gap beside it (a couple's knot).
        const fromParent =
          start.y >= parent.y && start.y <= parent.y + CARD_H + 1 && start.x >= parent.x - 50 && start.x <= parent.x + CARD_W + 50
        return endsOnChild && fromParent
      })
      if (!shown) hiddenLinks.push({ parentId: link.parentId, childId })
    }
  }
  return { duplicates, overlaps, throughCards, crossings, hiddenLinks }
}
