import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react"
import { HeartIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react"
import { PersonAvatar } from "@/components/person-avatar"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/context"
import { childIds, parentIds, partnerIds } from "@/lib/family"
import { kinshipFrom, kinshipKey } from "@/lib/kinship"
import { birthYear, lifespan } from "@/lib/person"
import { cn } from "@/lib/utils"
import type { Family } from "./family"

const CARD_W = 184
const CARD_H = 60
const PARTNER_GAP = 40
const SIBLING_GAP = 24
const ROW_GAP = 88
const LABEL_GUTTER = 120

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
  const byBirth = (a: string, b: string) => birthYear(family.byId.get(a)!) - birthYear(family.byId.get(b)!)

  type Unit = { id: string; partners: string[]; children: { unit: Unit; coParent: string | null }[]; width: number }

  function build(id: string): Unit {
    used.add(id)
    const partners = partnerIds(family.index, id).filter((p) => !used.has(p) && family.byId.has(p))
    partners.forEach((p) => used.add(p))
    const kids = childIds(family.index, id)
      .filter((c) => !used.has(c) && family.byId.has(c))
      .sort(byBirth)
    kids.forEach((k) => used.add(k))
    const children = kids.map((kid) => {
      used.delete(kid)
      return {
        unit: build(kid),
        coParent: parentIds(family.index, kid).find((p) => partners.includes(p)) ?? null,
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
    for (const partner of unit.partners) {
      const a = xs.get(unit.id)!
      const b = xs.get(partner)!
      const [l, r] = a < b ? [a + CARD_W, b] : [b + CARD_W, a]
      const link = (family.index.partnersOf.get(unit.id) ?? []).find(
        (p) => p.personAId === partner || p.personBId === partner,
      )
      lines.push({ d: `M${l} ${y + CARD_H / 2}H${r}`, kind: "partner" })
      knots.push({ x: (l + r) / 2, y: y + CARD_H / 2, ended: link?.endReason === "divorced" })
    }
    const childWidth =
      unit.children.reduce((s, c) => s + c.unit.width, 0) + Math.max(0, unit.children.length - 1) * SIBLING_GAP
    let cursor = left + (unit.width - childWidth) / 2
    const childY = y + CARD_H + ROW_GAP
    for (const { unit: child, coParent } of unit.children) {
      const childX = cursor + child.width / 2
      const own = xs.get(unit.id)!
      const origin = coParent
        ? { x: (Math.min(own, xs.get(coParent)!) + Math.max(own, xs.get(coParent)!) + CARD_W) / 2, y: y + CARD_H / 2 + 10 }
        : { x: own + CARD_W / 2, y: y + CARD_H }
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
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ moved: boolean; pinch: number | null }>({ moved: false, pinch: null })
  // Jumps the view makes on a button (center, fit, zoom buttons) glide; drags,
  // pinches and the wheel follow the hand directly.
  const [gliding, setGliding] = useState(false)
  const glideTimer = useRef<number | undefined>(undefined)
  const glide = () => {
    window.clearTimeout(glideTimer.current)
    setGliding(true)
    glideTimer.current = window.setTimeout(() => setGliding(false), 320)
  }
  const stopGlide = () => {
    window.clearTimeout(glideTimer.current)
    setGliding(false)
  }
  useEffect(() => () => window.clearTimeout(glideTimer.current), [])

  function centerOn(id: string, scale = view.scale, animate = false) {
    const box = viewport.current?.getBoundingClientRect()
    const target = placed.find((p) => p.id === id)
    if (!box || !target) return
    if (animate) glide()
    setView({
      scale,
      x: box.width / 2 - (target.x + CARD_W / 2) * scale,
      y: box.height / 3 - (target.y + CARD_H / 2) * scale,
    })
  }

  function fit() {
    const box = viewport.current?.getBoundingClientRect()
    if (!box) return
    const scale = Math.min(1, (box.width - 32) / width, (box.height - 120) / height)
    glide()
    setView({ scale, x: (box.width - width * scale) / 2, y: 40 })
  }

  function zoomAt(factor: number, px: number, py: number) {
    setView((v) => {
      const scale = Math.min(1.6, Math.max(0.25, v.scale * factor))
      return { scale, x: px - ((px - v.x) * scale) / v.scale, y: py - ((py - v.y) * scale) / v.scale }
    })
  }

  function zoom(factor: number) {
    const box = viewport.current?.getBoundingClientRect()
    if (!box) return
    glide()
    zoomAt(factor, box.width / 2, box.height / 2)
  }

  // A focused card that sits outside the view slides into it, so keyboard
  // focus never lands on something hidden.
  function revealCard(id: string) {
    const box = viewport.current?.getBoundingClientRect()
    const target = placed.find((p) => p.id === id)
    if (!box || !target) return
    const left = view.x + target.x * view.scale
    const top = view.y + target.y * view.scale
    const inside = left >= 0 && top >= 0 && left + CARD_W * view.scale <= box.width && top + CARD_H * view.scale <= box.height - 64
    if (!inside) centerOn(id, view.scale, true)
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
      setView((v) => ({ ...v, x: v.x + move[0], y: v.y + move[1] }))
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
      stopGlide()
      const box = el!.getBoundingClientRect()
      // Line and page deltas (Firefox mouse wheels) become pixels.
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.height : 1
      const dx = event.deltaX * unit
      const dy = event.deltaY * unit
      if (event.ctrlKey || event.metaKey) {
        zoomAt(Math.exp(-Math.max(-10, Math.min(10, dy)) * 0.01), event.clientX - box.left, event.clientY - box.top)
      } else {
        setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }))
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [])

  // Center on the focus before paint, so the canvas never flashes at the origin.
  const firstCenter = useRef(true)
  useLayoutEffect(() => {
    centerOn(focusId, view.scale, !firstCenter.current)
    firstCenter.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, rootId])

  function onPointerDown(event: ReactPointerEvent) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 1) gesture.current = { moved: false, pinch: null }
    stopGlide()
  }

  function onPointerMove(event: ReactPointerEvent) {
    const last = pointers.current.get(event.pointerId)
    if (!last) return
    const dx = event.clientX - last.x
    const dy = event.clientY - last.y
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      const box = viewport.current!.getBoundingClientRect()
      if (gesture.current.pinch) zoomAt(distance / gesture.current.pinch, (a!.x + b!.x) / 2 - box.left, (a!.y + b!.y) / 2 - box.top)
      gesture.current = { moved: true, pinch: distance }
      return
    }
    if (!gesture.current.moved && Math.hypot(dx, dy) < 3) return
    if (!gesture.current.moved) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    gesture.current.moved = true
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
  }

  function onPointerUp(event: ReactPointerEvent) {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) gesture.current.pinch = null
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
        className={cn(
          "tree-dots absolute inset-0 cursor-grab touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing",
          gliding &&
            "transition-[background-position,background-size] duration-300 ease-[cubic-bezier(0.77,0,0.175,1)] motion-reduce:transition-none",
        )}
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${22 * view.scale}px ${22 * view.scale}px` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <div
          className={cn(
            "absolute top-0 left-0 origin-top-left",
            gliding && "transition-transform duration-300 ease-[cubic-bezier(0.77,0,0.175,1)] motion-reduce:transition-none",
          )}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, width, height }}
        >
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
                style={{ left: x, top: y, width: CARD_W, height: CARD_H }}
                className={cn(
                  "absolute flex items-center gap-2.5 rounded-xl bg-card px-2.5 text-left shadow-xs ring-1 ring-foreground/10 transition-[box-shadow] duration-150 hover:ring-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  id === focusId && "ring-2 ring-primary hover:ring-primary",
                  id === selectedId && id !== focusId && "ring-2 ring-foreground/40",
                )}
              >
                <PersonAvatar person={person} className="size-8 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] leading-tight font-medium">{person.nickname ?? person.name}</span>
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
        <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-card/90 px-3 py-2 text-xs text-muted-foreground shadow-xs ring-1 ring-foreground/10 backdrop-blur">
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
