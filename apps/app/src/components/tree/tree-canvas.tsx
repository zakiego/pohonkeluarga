import { useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { HeartIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react"
import { PersonAvatar } from "@/components/person-avatar"
import { usePersonName } from "@/components/person-name"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/context"
import { kinshipFrom, kinshipKey, type Connection } from "@/lib/kinship"
import { cardNickname, isUnnamed, lifespan } from "@/lib/person"
import { cn } from "@/lib/utils"
import type { Family } from "./family"
import type { TreeView } from "@/lib/tree-view"
import { MAX_ZOOM, MIN_ZOOM, cameraFromView, sameCamera, viewFromCamera, type Camera, type CanvasView } from "@/lib/tree-camera"
import { CARD_H, CARD_W, ROW_GAP, layoutBothSides, layoutConnection, layoutTree, type SidesToJoin } from "./layout"

type View = CanvasView

const MIN_SCALE = MIN_ZOOM
const MAX_SCALE = MAX_ZOOM
// How long the canvas sits still before its spot is reported, so a drag or a
// glide doesn't rewrite the URL every frame.
const CAMERA_DELAY = 400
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

export function TreeCanvas({
  family,
  focusId,
  rootId,
  sides,
  connection,
  display,
  selectedId,
  camera,
  onCameraChange,
  ready = true,
  onPress,
  cardAction,
  children,
}: {
  family: Family
  focusId: string
  // The top of the branch to draw, from branchesAround.
  rootId: string
  // The father's and mother's branches to draw side by side instead, from bothSides.
  sides?: SidesToJoin | null
  // Only the line of people from the focus to someone else, drawn on its own
  // instead of the branch. Steps may stop short when no line joins the two.
  connection?: { ids: string[]; steps: Connection["steps"] } | null
  // What the viewer chose to see: generations, partners, card details.
  display: TreeView
  selectedId: string | null
  // Where to look on the first paint instead of centering on the focus. Read
  // once: later changes come from the canvas itself.
  camera?: Camera | null
  // The spot the canvas settled on after it moved.
  onCameraChange?: (camera: Camera) => void
  // False while the page still waits for something that reshapes the tree
  // (the viewer's saved view), so the first spot is picked on the final shape.
  ready?: boolean
  // A tap or click on a card, never the end of a drag.
  onPress: (id: string) => void
  // A small control pinned to a card's corner, shown on hover or keyboard focus.
  cardAction?: (id: string) => ReactNode
  // Controls pinned to the top of the canvas.
  children?: ReactNode
}) {
  const { t } = useT()
  const nameOf = usePersonName()
  const kin = useMemo(() => kinshipFrom(family.index, family.people, focusId), [family, focusId])
  const { placed, lines, knots, depths, width, height } = useMemo(() => {
    if (connection) return layoutConnection(family, connection)
    const options = { focusId, below: display.below, formerPartners: display.formerPartners }
    return sides ? layoutBothSides(family, sides, options) : layoutTree(family, rootId, options)
  }, [family, rootId, sides, connection, focusId, display.below, display.formerPartners])
  // The other end of a connection is marked like the focus.
  const otherEnd = connection ? connection.ids[connection.ids.length - 1] : null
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
  const initialCamera = useRef(camera ?? null)
  const reported = useRef<Camera | null>(null)
  const reportTimer = useRef<number | undefined>(undefined)
  const reportCamera = useRef(onCameraChange)
  reportCamera.current = onCameraChange

  // Tells the page where the canvas is looking once it has stopped moving.
  function scheduleReport() {
    window.clearTimeout(reportTimer.current)
    reportTimer.current = window.setTimeout(() => {
      if (motion.current) return scheduleReport()
      const rect = viewport.current?.getBoundingClientRect()
      if (!rect) return
      const next = cameraFromView(view.current, rect.width, rect.height)
      if (sameCamera(next, reported.current)) return
      reported.current = next
      reportCamera.current?.(next)
    }, CAMERA_DELAY)
  }

  function paint() {
    frame.current = 0
    const { x, y, scale } = view.current
    const content = layer.current
    const grid = dots.current
    if (!content || !grid) return
    content.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
    // Both start hidden (see the markup), so the tree shows only once placed.
    content.style.visibility = "visible"
    grid.style.visibility = "visible"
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
    scheduleReport()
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
      window.clearTimeout(reportTimer.current)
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

  // The whole connection in view, centered between the bar on top and the
  // legend and zoom buttons at the bottom.
  function fitted(): View | null {
    const rect = viewport.current?.getBoundingClientRect()
    if (!rect) return null
    const top = 72
    const bottom = 112
    const room = Math.max(1, rect.height - top - bottom)
    const scale = Math.max(MIN_SCALE, Math.min(1, (rect.width - 32) / width, room / height))
    return { scale, x: (rect.width - width * scale) / 2, y: top + (room - height * scale) / 2 }
  }

  function fit() {
    const rect = viewport.current?.getBoundingClientRect()
    if (!rect) return
    const whole = connection && fitted()
    if (whole) return glideTo(whole)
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
  // A spot from the URL wins on the first paint, so a reload opens where the
  // viewer left off. A new branch or view moves the focus card, so the view
  // follows it.
  // A connection is framed whole instead.
  const focusCard = placed.find((p) => p.id === focusId)
  const connectionKey = connection ? `${connection.ids.join(">")}:${width}:${height}` : null
  // The focus and its card's spot the view last followed. A run with nothing
  // new (React runs effects twice in development) leaves the view alone.
  const followed = useRef<string | null>(null)
  const wasConnection = useRef(false)
  useLayoutEffect(() => {
    if (!ready) return
    const key = connectionKey ?? `${focusId}:${focusCard?.x}:${focusCard?.y}`
    if (key === followed.current) return
    const first = followed.current === null
    // A connection opened, left or reversed: a whole new set of cards.
    const swapped = !first && (connectionKey !== null || wasConnection.current)
    const rect = viewport.current?.getBoundingClientRect()
    const saved = first && initialCamera.current && rect ? initialCamera.current : null
    const next =
      saved && rect
        ? viewFromCamera(saved, rect.width, rect.height)
        : connectionKey
          ? fitted()
          : // Back from a connection at its own zoom, which may be far out.
            centered(focusId, swapped ? 1 : view.current.scale)
    if (!next || !rect) {
      // Nothing to center on yet: show the tree where it is, never keep it hidden.
      if (first) paint()
      return
    }
    followed.current = key
    wasConnection.current = connectionKey !== null
    if (first) {
      view.current = next
      // The opening spot is already what the URL says, or the plain default,
      // so it isn't reported as a move.
      reported.current = saved ?? cameraFromView(next, rect.width, rect.height)
      paint()
    } else if (swapped) {
      // Opening, leaving or reversing a connection swaps every card at once.
      // A glide would carry the new cards from a frame meant for the old
      // ones, so the view jumps and the new set fades in instead.
      stopMotion()
      setView(next)
      const el = layer.current
      if (el && !reducedMotion()) {
        el.getAnimations().forEach((a) => a.cancel())
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" })
      }
    } else glideTo(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, focusId, focusCard?.x, focusCard?.y, connectionKey])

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

  // A far line (a parent link to someone drawn elsewhere, like a cousin who
  // married in) is lighter, so it reads as a second link, not the main one.
  const stroke = (kind: string, far?: boolean) =>
    kind === "partner"
      ? { stroke: "var(--color-foreground)", strokeOpacity: 0.45, strokeWidth: 1.5 }
      : {
          stroke: "var(--color-primary)",
          strokeOpacity: far ? 0.4 : 0.75,
          strokeWidth: far ? 1.5 : 2,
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
            can't reset the view. The server can't know the screen size, so
            the tree and the dots start hidden and paint() shows them: a
            reload never flashes the tree at the corner before it moves. */}
        <div ref={dots} aria-hidden className="tree-dots pointer-events-none invisible absolute will-change-transform" />
        <div
          ref={layer}
          className="invisible absolute top-0 left-0 origin-top-left will-change-transform [backface-visibility:hidden]"
          style={{ width, height }}
        >
          {/* A connection's rows are generations apart, but not numbered from the top of the family. */}
          {!connection && Array.from({ length: depths }, (_, depth) => (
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
              <path key={i} d={line.d} fill="none" strokeLinecap="round" {...stroke(line.kind, line.far)} />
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
            const nickname = cardNickname(person)
            const label = display.kinLabels && k && k !== "self" ? t(kinshipKey(k, person.gender)) : null
            const action = cardAction?.(id)
            return (
              <div key={id} className="group/card absolute" style={{ left: x, top: y, width: CARD_W, height: CARD_H }}>
                <button
                  type="button"
                  // detail is 0 for Enter or Space, which never follows a drag.
                  onClick={(event) => (event.detail === 0 || !gesture.current.moved) && onPress(id)}
                  // Only keyboard focus moves the view; a press already sees the card.
                  onFocus={(event) => event.currentTarget.matches(":focus-visible") && revealCard(id)}
                  title={nameOf(person)}
                  className={cn(
                    "flex size-full items-center gap-2.5 rounded-xl bg-card px-2.5 text-left shadow-xs ring-1 ring-foreground/10 transition-[box-shadow] duration-150 group-hover/card:ring-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    (id === focusId || id === otherEnd) && "ring-2 ring-primary group-hover/card:ring-primary",
                    id === selectedId && id !== focusId && id !== otherEnd && "ring-2 ring-foreground/40",
                  )}
                >
                  <PersonAvatar person={person} className="size-8 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-[13px] leading-tight font-medium",
                        isUnnamed(person) && "font-normal text-muted-foreground",
                      )}
                    >
                      {nameOf(person)}
                    </span>
                    <span className="block truncate text-xs leading-tight text-muted-foreground">
                      {[nickname && `“${nickname}”`, label, display.years && lifespan(person)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
                {action && (
                  // Hidden until the card is hovered or keyboard focus reaches it. With no
                  // hover (a phone), it shows on the centered card, which a tap
                  // has just picked. A drag that ends on it never follows it.
                  <span
                    onClickCapture={(event) => {
                      if (event.detail !== 0 && gesture.current.moved) {
                        event.preventDefault()
                        event.stopPropagation()
                      }
                    }}
                    className={cn(
                      "pointer-events-none absolute -top-2 -right-2 scale-90 opacity-0 transition-[opacity,scale] duration-150 ease-out motion-reduce:scale-100",
                      "group-hover/card:pointer-events-auto group-hover/card:scale-100 group-hover/card:opacity-100",
                      "group-has-[:focus-visible]/card:pointer-events-auto group-has-[:focus-visible]/card:scale-100 group-has-[:focus-visible]/card:opacity-100",
                      id === focusId && "[@media(hover:none)]:pointer-events-auto [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-100",
                    )}
                  >
                    {action}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
      {children && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex min-w-0 gap-2 p-3 *:pointer-events-auto">{children}</div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto flex min-h-8 min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-card px-2.5 py-1.5 text-xs whitespace-nowrap text-muted-foreground shadow-xs ring-1 ring-foreground/10">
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
        {/* Stacked like a map's zoom, so the legend keeps one line beside it on a phone. */}
        <ButtonGroup orientation="vertical" className="pointer-events-auto bg-card shadow-xs">
          <Tooltip>
            <TooltipTrigger
              render={<Button variant="outline" size="icon" aria-label={t("tree.zoomOut")} onClick={() => zoom(1 / 1.25)} />}
            >
              <MinusIcon />
            </TooltipTrigger>
            <TooltipContent>{t("tree.zoomOut")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={<Button variant="outline" size="icon" aria-label={t("tree.zoomIn")} onClick={() => zoom(1.25)} />}
            >
              <PlusIcon />
            </TooltipTrigger>
            <TooltipContent>{t("tree.zoomIn")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
render={<Button variant="outline" size="icon" aria-label={t("tree.fit")} onClick={fit} />}>
              <MaximizeIcon />
            </TooltipTrigger>
            <TooltipContent>{t("tree.fit")}</TooltipContent>
          </Tooltip>
        </ButtonGroup>
      </div>
    </div>
  )
}
