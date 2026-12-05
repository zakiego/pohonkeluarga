import { useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react"
import { HeartIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react"
import { PersonAvatar } from "@/components/person-avatar"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/context"
import { childIds, parentIds, partnerIds } from "@/lib/family"
import { kinshipFrom, kinshipKey } from "@/lib/kinship"
import { compareBirth, lifespan, shortName } from "@/lib/person"
import { cn } from "@/lib/utils"
import type { Family } from "./family"

const CARD_W = 184
const CARD_H = 60
const PARTNER_GAP = 40
const SIBLING_GAP = 24
const ROW_GAP = 88
const LABEL_GUTTER = 120

type View = { x: number; y: number; scale: number }

const MIN_SCALE = 0.25
const MAX_SCALE = 1.6
// How much speed a fling keeps each millisecond. 0.996 coasts a fast flick
// (2px per ms) about 500px, a little short of iOS scrolling (0.998).
const FRICTION = 0.996
const MAX_SPEED = 4
// How far a finger can wobble on a tap before the press becomes a drag.
const TAP_SLOP = 5

const mod = (n: number, m: number) => ((n % m) + m) % m
const clampSpeed = (v: number) => Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v))
// The curve of cubic-bezier(0.77, 0, 0.175, 1), close enough for a 320ms glide.
const easeInOut = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2)
const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

type Placed = { id: string; x: number; y: number; depth: number }
type Line = { d: string; kind: string }
type Knot = { x: number; y: number; ended: boolean }

// The eldest ancestor up the first-parent line, so the canvas shows the
// branch the focus person belongs to.
export function topAncestor(family: Family, id: string): string {
  const seen = new Set<string>()
  let current = id
  while (!seen.has(current)) {
    seen.add(current)
    const parents = parentIds(family.index, current)
    if (parents.length === 0) return current
    current = parents[0]!
  }
  return current
}

// Smooth S-curve from a parent (or couple) down to a child.
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const mid = (y1 + y2) / 2
  return `M${x1} ${y1}C${x1} ${mid},${x2} ${mid},${x2} ${y2}`
}

// A descendant layout: each person with their partners is one unit, centered
// over the units of their children.
export function layoutTree(family: Family, rootId: string) {
  const placed: Placed[] = []
  const lines: Line[] = []
  const knots: Knot[] = []
  const used = new Set<string>()
  const byBirth = (a: string, b: string) => compareBirth(family.byId.get(a)!, family.byId.get(b)!)

  type Unit = { id: string; partners: string[]; children: { unit: Unit; coParent: string | null }[]; width: number }

  // A child's other parents, biological first, then adopted. Step parents
  // aren't co-parents: their line comes through the marriage.
  const otherParents = (kid: string, id: string) =>
    (family.index.parentsOf.get(kid) ?? [])
      .filter((l) => l.parentId !== id && l.kind !== "step")
      .sort((a, b) => Number(a.kind !== "biological") - Number(b.kind !== "biological"))
      .map((l) => l.parentId)

  function build(id: string): Unit {
    used.add(id)
    const partners = partnerIds(family.index, id).filter((p) => !used.has(p) && family.byId.has(p))
    partners.forEach((p) => used.add(p))
    const kids = childIds(family.index, id)
      .filter((c) => !used.has(c) && family.byId.has(c))
      .sort(byBirth)
    // A child's other parent who was never recorded as a partner (parents who
    // didn't marry, or a marriage nobody added yet) still stands beside this
    // parent, so the child's second line has somewhere to come from.
    for (const kid of kids) {
      const others = otherParents(kid, id)
      // A partner already raising this child (an adoptive or remarried
      // parent) keeps the line, so birth parents elsewhere stay where they are.
      if (others.some((p) => partners.includes(p))) continue
      const other = others[0]
      if (other && !used.has(other) && family.byId.has(other)) {
        partners.push(other)
        used.add(other)
      }
    }
    kids.forEach((k) => used.add(k))
    const children = kids.map((kid) => {
      used.delete(kid)
      return {
        unit: build(kid),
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

  const root = build(rootId)
  place(root, LABEL_GUTTER, 0)
  const depths = Math.max(...placed.map((p) => p.depth)) + 1
  return { placed, lines, knots, depths, width: root.width + LABEL_GUTTER, height: depths * (CARD_H + ROW_GAP) - ROW_GAP }
}

export function TreeCanvas({
  family,
  focusId,
  selectedId,
  onSelect,
}: {
  family: Family
  focusId: string
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const { t } = useT()
  const kin = useMemo(() => kinshipFrom(family.index, family.people, focusId), [family, focusId])
  const rootId = useMemo(() => topAncestor(family, focusId), [family, focusId])
  const { placed, lines, knots, depths, width, height } = useMemo(() => layoutTree(family, rootId), [family, rootId])
  const viewport = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const dots = useRef<HTMLDivElement>(null)
  // The view lives in a ref and is written straight to the DOM once a frame,
  // so a drag or a pinch never re-renders the tree. Only the transform
  // changes, which the GPU moves without repainting the cards.
  const view = useRef<View>({ x: 0, y: 0, scale: 1 })
  const frame = useRef(0)
  const motion = useRef(0)
  const glideTarget = useRef<View | null>(null)
  const settle = useRef<number | undefined>(undefined)
  const rasterScale = useRef(1)
  const cell = useRef(0)
  const box = useRef<DOMRect | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ moved: boolean; pinch: { distance: number; mid: { x: number; y: number } } | null }>({
    moved: false,
    pinch: null,
  })
  const samples = useRef<{ t: number; x: number; y: number }[]>([])

  function paint() {
    frame.current = 0
    const { x, y, scale } = view.current
    const content = layer.current
    const grid = dots.current
    if (!content || !grid) return
    content.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
    if (scale !== rasterScale.current) {
      // will-change keeps a zoom from redrawing the tree every frame. Once the
      // scale settles, dropping it for one frame redraws the text sharp. A pan
      // never gets here, so dragging never redraws the tree.
      window.clearTimeout(settle.current)
      settle.current = window.setTimeout(() => {
        const el = layer.current
        if (!el) return
        rasterScale.current = view.current.scale
        el.style.willChange = "auto"
        requestAnimationFrame(() => (el.style.willChange = ""))
      }, 200)
    }
    // The dot grid is one tile bigger than the view on every side and slides
    // by less than a tile, so panning never repaints it.
    const size = 22 * scale
    if (size !== cell.current) {
      cell.current = size
      grid.style.backgroundSize = `${size}px ${size}px`
      grid.style.inset = `${-size}px`
    }
    grid.style.transform = `translate3d(${mod(x, size)}px, ${mod(y, size)}px, 0)`
  }

  function requestPaint() {
    if (!frame.current) frame.current = requestAnimationFrame(paint)
  }

  function setView(next: View) {
    view.current = next
    requestPaint()
  }

  function stopMotion() {
    cancelAnimationFrame(motion.current)
    motion.current = 0
    glideTarget.current = null
  }

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      cancelAnimationFrame(motion.current)
      window.clearTimeout(settle.current)
    },
    [],
  )

  // Jumps the view makes on a button (center, fit, zoom buttons) glide; drags,
  // pinches and the wheel follow the hand directly.
  function glideTo(to: View) {
    stopMotion()
    if (reducedMotion()) return setView(to)
    const from = { ...view.current }
    const start = performance.now()
    glideTarget.current = to
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 320)
      const e = easeInOut(t)
      view.current = {
        x: from.x + (to.x - from.x) * e,
        y: from.y + (to.y - from.y) * e,
        scale: from.scale + (to.scale - from.scale) * e,
      }
      paint()
      if (t < 1) motion.current = requestAnimationFrame(step)
      else stopMotion()
    }
    motion.current = requestAnimationFrame(step)
  }

  // A flick keeps the canvas moving and slows it down the way a phone's own
  // scrolling does.
  function fling(vx: number, vy: number) {
    stopMotion()
    if (reducedMotion()) return
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      const decay = Math.pow(FRICTION, dt)
      vx *= decay
      vy *= decay
      const v = view.current
      view.current = { ...v, x: v.x + vx * dt, y: v.y + vy * dt }
      paint()
      motion.current = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0
    }
    motion.current = requestAnimationFrame(step)
  }

  function centered(id: string, scale: number): View | null {
    const rect = viewport.current?.getBoundingClientRect()
    const target = placed.find((p) => p.id === id)
    if (!rect || !target) return null
    return {
      scale,
      x: rect.width / 2 - (target.x + CARD_W / 2) * scale,
      y: rect.height / 3 - (target.y + CARD_H / 2) * scale,
    }
  }

  function fit() {
    const rect = viewport.current?.getBoundingClientRect()
    if (!rect) return
    const scale = Math.min(1, (rect.width - 32) / width, (rect.height - 120) / height)
    glideTo({ scale, x: (rect.width - width * scale) / 2, y: 40 })
  }

  function zoomed(v: View, factor: number, px: number, py: number): View {
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor))
    return { scale, x: px - ((px - v.x) * scale) / v.scale, y: py - ((py - v.y) * scale) / v.scale }
  }

  function zoom(factor: number) {
    const rect = viewport.current?.getBoundingClientRect()
    if (!rect) return
    // A second press during a glide zooms from where the first one lands.
    glideTo(zoomed(glideTarget.current ?? view.current, factor, rect.width / 2, rect.height / 2))
  }

  // A focused card that sits outside the view slides into it, so keyboard
  // focus never lands on something hidden.
  function revealCard(id: string) {
    const rect = viewport.current?.getBoundingClientRect()
    const target = placed.find((p) => p.id === id)
    if (!rect || !target) return
    const v = view.current
    const left = v.x + target.x * v.scale
    const top = v.y + target.y * v.scale
    const inside =
      left >= 0 && top >= 0 && left + CARD_W * v.scale <= rect.width && top + CARD_H * v.scale <= rect.height - 64
    const next = centered(id, v.scale)
    if (!inside && next) glideTo(next)
  }

  function onKeyDown(event: ReactKeyboardEvent) {
    const step = 48
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }
    const move = moves[event.key]
    if (move && event.target === event.currentTarget) {
      event.preventDefault()
      stopMotion()
      const v = view.current
      setView({ ...v, x: v.x + move[0], y: v.y + move[1] })
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault()
      zoom(1.25)
    } else if (event.key === "-") {
      event.preventDefault()
      zoom(1 / 1.25)
    }
  }

  // The wheel needs a non-passive listener to stop the page from zooming too.
  // A trackpad pinch (ctrlKey) or a mouse wheel with Ctrl zooms; a two-finger
  // scroll pans.
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    function onWheel(event: WheelEvent) {
      event.preventDefault()
      stopMotion()
      const rect = el!.getBoundingClientRect()
      // Line and page deltas (Firefox mouse wheels) become pixels.
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
      const dx = event.deltaX * unit
      const dy = event.deltaY * unit
      const v = view.current
      if (event.ctrlKey || event.metaKey) {
        const factor = Math.exp(-Math.max(-10, Math.min(10, dy)) * 0.01)
        setView(zoomed(v, factor, event.clientX - rect.left, event.clientY - rect.top))
      } else {
        setView({ ...v, x: v.x - dx, y: v.y - dy })
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The canvas has its own zoom, so the page must not pinch-zoom while it's on
  // screen. A pinch that starts on the header or the zoom buttons would zoom
  // the page, push the header and controls out of view, and leave only the
  // canvas, which swallows every gesture, so there's no way to pinch back out.
  // touch-action on the root covers Chrome and modern Safari; gesturestart is
  // WebKit's own pinch event and catches the rest of iOS.
  useEffect(() => {
    const root = document.documentElement
    const previous = root.style.touchAction
    root.style.touchAction = "pan-x pan-y"
    const stopPinch = (event: Event) => event.preventDefault()
    document.addEventListener("gesturestart", stopPinch, { passive: false })
    return () => {
      root.style.touchAction = previous
      document.removeEventListener("gesturestart", stopPinch)
    }
  }, [])

  // Center on the focus before paint, so the canvas never flashes at the origin.
  const firstCenter = useRef(true)
  useLayoutEffect(() => {
    const next = centered(focusId, view.current.scale)
    if (next) {
      if (firstCenter.current) {
        view.current = next
        paint()
      } else glideTo(next)
    }
    firstCenter.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, rootId])

  function onPointerDown(event: ReactPointerEvent) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 1) gesture.current = { moved: false, pinch: null }
    box.current = viewport.current!.getBoundingClientRect()
    samples.current = []
    stopMotion()
  }

  function onPointerMove(event: ReactPointerEvent) {
    const last = pointers.current.get(event.pointerId)
    if (!last) return
    if (pointers.current.size === 1 && !gesture.current.moved) {
      // The slop counts from where the finger went down, not from the last
      // event, so a slow drag still starts. The finger hasn't moved as far as
      // a tap might wobble yet, so the card under it can still be pressed.
      if (Math.hypot(event.clientX - last.x, event.clientY - last.y) < TAP_SLOP) return
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
      gesture.current.moved = true
    }
    const dx = event.clientX - last.x
    const dy = event.clientY - last.y
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 2) {
      // The point between the fingers stays under them, so a pinch pans and
      // zooms at once, like a map.
      const [a, b] = [...pointers.current.values()]
      const rect = box.current ?? viewport.current!.getBoundingClientRect()
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      const mid = { x: (a!.x + b!.x) / 2 - rect.left, y: (a!.y + b!.y) / 2 - rect.top }
      const prev = gesture.current.pinch
      if (prev && prev.distance > 0) {
        const v = view.current
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (v.scale * distance) / prev.distance))
        const k = scale / v.scale
        setView({ scale, x: mid.x - (prev.mid.x - v.x) * k, y: mid.y - (prev.mid.y - v.y) * k })
      }
      gesture.current = { moved: true, pinch: { distance, mid } }
      samples.current = []
      return
    }
    const now = performance.now()
    samples.current.push({ t: now, x: event.clientX, y: event.clientY })
    while (samples.current.length > 2 && now - samples.current[0]!.t > 100) samples.current.shift()
    const v = view.current
    setView({ ...v, x: v.x + dx, y: v.y + dy })
  }

  function onPointerUp(event: ReactPointerEvent) {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) gesture.current.pinch = null
    if (pointers.current.size === 1) {
      // The finger left on the glass carries on panning from where it is.
      samples.current = []
      return
    }
    if (pointers.current.size > 0 || event.type === "pointercancel") return
    const list = samples.current
    samples.current = []
    const first = list[0]
    const latest = list[list.length - 1]
    const now = performance.now()
    // A finger that stopped before lifting means the person meant to stop.
    if (!first || !latest || latest === first || now - latest.t > 60) return
    const dt = latest.t - first.t
    if (dt <= 0) return
    const vx = clampSpeed((latest.x - first.x) / dt)
    const vy = clampSpeed((latest.y - first.y) / dt)
    if (Math.hypot(vx, vy) > 0.15) fling(vx, vy)
  }

  const stroke = (kind: string) =>
    kind === "partner"
      ? { stroke: "var(--color-foreground)", strokeOpacity: 0.45, strokeWidth: 1.5 }
      : {
          stroke: "var(--color-primary)",
          strokeOpacity: 0.75,
          strokeWidth: 2,
          strokeDasharray: kind === "biological" ? undefined : "5 5",
        }

  return (
    <div className="absolute inset-0 overflow-hidden bg-background">
      <div
        ref={viewport}
        role="application"
        aria-label={t("tree.canvasLabel")}
        tabIndex={0}
        className="absolute inset-0 cursor-grab touch-none select-none outline-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        {/* Transforms are set by paint(), never by render, so a re-render
            can't reset the view. */}
        <div ref={dots} aria-hidden className="tree-dots pointer-events-none absolute will-change-transform" />
        <div ref={layer} className="absolute top-0 left-0 origin-top-left will-change-transform [backface-visibility:hidden]" style={{ width, height }}>
          {Array.from({ length: depths }, (_, depth) => (
            <span
              key={depth}
              className="absolute left-0 text-xs font-medium text-muted-foreground"
              style={{ top: depth * (CARD_H + ROW_GAP) + CARD_H / 2 - 8 }}
            >
              {t("tree.generation", { n: depth + 1 })}
            </span>
          ))}
          <svg className="absolute inset-0 overflow-visible" width={width} height={height} aria-hidden>
            {lines.map((line, i) => (
              <path key={i} d={line.d} fill="none" strokeLinecap="round" {...stroke(line.kind)} />
            ))}
          </svg>
          {knots.map((knot, i) => (
            <span
              key={i}
              aria-hidden
              className="absolute grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-card text-muted-foreground ring-1 ring-foreground/15"
              style={{ left: knot.x, top: knot.y }}
            >
              <HeartIcon className={cn("size-3", knot.ended ? "opacity-40" : "fill-current")} />
            </span>
          ))}
          {placed.map(({ id, x, y }) => {
            const person = family.byId.get(id)!
            const k = kin.get(id)
            const label = k && k !== "self" ? t(kinshipKey(k, person.gender)) : null
            return (
              <button
                key={id}
                type="button"
                // detail is 0 for Enter or Space, which never follows a drag.
                onClick={(event) => (event.detail === 0 || !gesture.current.moved) && onSelect(id)}
                // Only keyboard focus moves the view; a press already sees the card.
                onFocus={(event) => event.currentTarget.matches(":focus-visible") && revealCard(id)}
                title={person.name}
                style={{ left: x, top: y, width: CARD_W, height: CARD_H }}
                className={cn(
                  "absolute flex items-center gap-2.5 rounded-xl bg-card px-2.5 text-left shadow-xs ring-1 ring-foreground/10 transition-[box-shadow] duration-150 hover:ring-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  id === focusId && "ring-2 ring-primary hover:ring-primary",
                  id === selectedId && id !== focusId && "ring-2 ring-foreground/40",
                )}
              >
                <PersonAvatar person={person} className="size-8 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] leading-tight font-medium">{shortName(person)}</span>
                  <span className="block truncate text-xs leading-tight text-muted-foreground">
                    {[label, lifespan(person)].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-card/95 px-3 py-2 text-xs text-muted-foreground shadow-xs ring-1 ring-foreground/10">
          <span className="flex items-center gap-1.5">
            <svg width="20" height="4" aria-hidden>
              <path d="M1 2H19" {...stroke("biological")} />
            </svg>
            {t("relation.biological")}
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="20" height="4" aria-hidden>
              <path d="M1 2H19" {...stroke("adopted")} />
            </svg>
            {t("relation.adopted")} · {t("relation.step")}
          </span>
          <span className="flex items-center gap-1.5">
            <HeartIcon className="size-3 fill-current" />
            {t("person.partners")}
          </span>
        </div>
        <ButtonGroup className="pointer-events-auto bg-card shadow-xs">
          <Tooltip>
            <TooltipTrigger render={<Button variant="outline" size="icon" aria-label={t("tree.zoomOut")} onClick={() => zoom(1 / 1.25)} />}>
              <MinusIcon />
            </TooltipTrigger>
            <TooltipContent>{t("tree.zoomOut")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger render={<Button variant="outline" size="icon" aria-label={t("tree.zoomIn")} onClick={() => zoom(1.25)} />}>
              <PlusIcon />
            </TooltipTrigger>
            <TooltipContent>{t("tree.zoomIn")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger render={<Button variant="outline" size="icon" aria-label={t("tree.fit")} onClick={fit} />}>
              <MaximizeIcon />
            </TooltipTrigger>
            <TooltipContent>{t("tree.fit")}</TooltipContent>
          </Tooltip>
        </ButtonGroup>
      </div>
    </div>
  )
}
