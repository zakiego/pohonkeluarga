"use client"

import { useEffect, useRef, useState } from "react"

// The hero: a small family on the app's canvas, in the app's light colors. Every few seconds the tree is
// seen from someone else, and every card renames itself (Ayah becomes Paman,
// Adik becomes Sepupu), which is the app's own idea. The names are made up.

type Id = "rahman" | "aminah" | "hasan" | "fatimah" | "rukayah" | "junaidi" | "budi" | "rina" | "fajar"

const NAMES: Record<Id, string> = {
  rahman: "Abdul Rahman",
  aminah: "Siti Aminah",
  hasan: "Hasan",
  fatimah: "Fatimah",
  rukayah: "Rukayah",
  junaidi: "Junaidi",
  budi: "Budi",
  rina: "Rina",
  fajar: "Fajar",
}

const HUES: Record<Id, number> = {
  rahman: 60,
  aminah: 340,
  hasan: 220,
  fatimah: 25,
  rukayah: 300,
  junaidi: 185,
  budi: 145,
  rina: 260,
  fajar: 95,
}

// How each person is called, seen from the focus: the labels the app computes.
const KIN: Partial<Record<Id, Partial<Record<Id, string>>>> = {
  budi: { rahman: "Kakek", aminah: "Nenek", hasan: "Ayah", fatimah: "Ibu", rukayah: "Bibi", junaidi: "Paman", rina: "Adik", fajar: "Sepupu" },
  fajar: { rahman: "Kakek", aminah: "Nenek", hasan: "Paman", fatimah: "Bibi", rukayah: "Ibu", junaidi: "Ayah", budi: "Sepupu", rina: "Sepupu" },
  hasan: { rahman: "Ayah", aminah: "Ibu", fatimah: "Istri", rukayah: "Adik", junaidi: "Ipar", budi: "Anak", rina: "Anak", fajar: "Keponakan" },
  rina: { rahman: "Kakek", aminah: "Nenek", hasan: "Ayah", fatimah: "Ibu", rukayah: "Bibi", junaidi: "Paman", budi: "Kakak", fajar: "Sepupu" },
}

type Layout = {
  width: number
  height: number
  cardW: number
  cards: [Id, number, number][]
  knots: [number, number][]
  curves: [number, number, number, number][]
  partnerLines: [number, number, number][]
  sequence: Id[]
}

const CARD_H = 48

const WIDE: Layout = {
  width: 800,
  height: 380,
  cardW: 150,
  cards: [
    ["rahman", 235, 30],
    ["aminah", 415, 30],
    ["hasan", 40, 170],
    ["fatimah", 220, 170],
    ["rukayah", 460, 170],
    ["junaidi", 640, 170],
    ["budi", 60, 310],
    ["rina", 230, 310],
    ["fajar", 550, 310],
  ],
  knots: [
    [400, 54],
    [205, 194],
    [625, 194],
  ],
  partnerLines: [
    [385, 415, 54],
    [190, 220, 194],
    [610, 640, 194],
  ],
  curves: [
    [400, 64, 115, 170],
    [400, 64, 535, 170],
    [205, 204, 135, 310],
    [205, 204, 305, 310],
    [625, 204, 625, 310],
  ],
  sequence: ["budi", "fajar", "hasan", "rina"],
}

const NARROW: Layout = {
  width: 420,
  height: 380,
  cardW: 170,
  cards: [
    ["rahman", 30, 30],
    ["aminah", 220, 30],
    ["hasan", 30, 170],
    ["fatimah", 220, 170],
    ["budi", 30, 310],
    ["rina", 220, 310],
  ],
  knots: [
    [210, 54],
    [210, 194],
  ],
  partnerLines: [
    [200, 220, 54],
    [200, 220, 194],
  ],
  curves: [
    [210, 64, 115, 170],
    [210, 204, 115, 310],
    [210, 204, 305, 310],
  ],
  sequence: ["budi", "hasan", "rina"],
}

const curve = ([x1, y1, x2, y2]: [number, number, number, number]) => {
  const mid = (y1 + y2) / 2
  return `M${x1} ${y1}C${x1} ${mid},${x2} ${mid},${x2} ${y2}`
}

function Canvas({ layout, focus, className }: { layout: Layout; focus: Id; className: string }) {
  const kin = KIN[focus] ?? {}
  return (
    <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className={className} role="img" aria-label={`A family tree seen from ${NAMES[focus]}`}>
      <defs>
        <pattern id={`dots-${layout.width}`} width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="rgb(0 0 0 / 0.13)" />
        </pattern>
      </defs>
      <rect width={layout.width} height={layout.height} fill={`url(#dots-${layout.width})`} />
      {layout.partnerLines.map(([x1, x2, y], i) => (
        <path key={`p${i}`} d={`M${x1} ${y}H${x2}`} stroke="rgb(0 0 0 / 0.28)" strokeWidth="1.5" />
      ))}
      {layout.curves.map((c, i) => (
        <path
          key={`c${i}`}
          d={curve(c)}
          fill="none"
          stroke="#2f7a5b"
          strokeOpacity="0.85"
          strokeWidth="2"
          strokeLinecap="round"
          pathLength={1}
          className="fs-curve"
          style={{ animationDelay: `${200 + i * 90}ms` }}
        />
      ))}
      {layout.knots.map(([x, y], i) => (
        <g key={`k${i}`} transform={`translate(${x} ${y})`}>
          <circle r="9" fill="#ffffff" stroke="rgb(0 0 0 / 0.14)" />
          <path
            d="M0 3.6C-2.6 1.7-4.2 0.2-4.2-1.5a2.1 2.1 0 0 1 4.2-0.6a2.1 2.1 0 0 1 4.2 0.6C4.2 0.2 2.6 1.7 0 3.6Z"
            fill="#737373"
          />
        </g>
      ))}
      {layout.cards.map(([id, x, y]) => {
        const isFocus = id === focus
        const label = isFocus ? "Dilihat dari sini" : (kin[id] ?? "")
        return (
          <g key={id} transform={`translate(${x} ${y})`}>
            <rect
              width={layout.cardW}
              height={CARD_H}
              rx="12"
              fill="#ffffff"
              stroke={isFocus ? "#2f7a5b" : "rgb(0 0 0 / 0.1)"}
              strokeWidth={isFocus ? 2 : 1}
              className="fs-card"
            />
            <circle cx="24" cy="24" r="14" fill={`oklch(0.93 0.045 ${HUES[id]})`} />
            <text x="24" y="28.5" textAnchor="middle" fontSize="11" fontWeight="600" fill={`oklch(0.38 0.08 ${HUES[id]})`}>
              {NAMES[id]
                .split(" ")
                .map((w) => w[0])
                .join("")
                .slice(0, 2)}
            </text>
            <text x="46" y="21" fontSize="13" fontWeight="550" fill="#171717">
              {NAMES[id]}
            </text>
            <text key={`${focus}-${id}`} x="46" y="37" fontSize="11.5" fill={isFocus ? "#2f7a5b" : "#6b6b6b"} className="fs-label">
              {label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function FamilyStage() {
  const root = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  const [running, setRunning] = useState(false)
  // The reader can stop the loop (WCAG 2.2.2); it then holds on the current view.
  const [paused, setPaused] = useState(false)
  // With reduced motion nothing plays, so there's nothing to pause.
  const [reduced, setReduced] = useState(false)

  // Runs only while the stage is on screen, the tab is visible and the reader
  // allows motion. Otherwise it holds on the first view.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    let visible = false
    const update = () => {
      setReduced(reduce.matches)
      setRunning(visible && !document.hidden && !reduce.matches)
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting)
      update()
    })
    if (root.current) observer.observe(root.current)
    document.addEventListener("visibilitychange", update)
    reduce.addEventListener("change", update)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", update)
      reduce.removeEventListener("change", update)
    }
  }, [])

  const playing = running && !paused
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setStep((s) => s + 1), 3200)
    return () => window.clearInterval(timer)
  }, [playing])

  const wideFocus = WIDE.sequence[step % WIDE.sequence.length]!
  const narrowFocus = NARROW.sequence[step % NARROW.sequence.length]!

  return (
    <div ref={root} className="fs-root" data-running={playing}>
      <Canvas layout={WIDE} focus={wideFocus} className="fs-wide" />
      <Canvas layout={NARROW} focus={narrowFocus} className="fs-narrow" />
      <div className="fs-caption">
        <span className="fs-wide-inline">Seen from {NAMES[wideFocus]}</span>
        <span className="fs-narrow-inline">Seen from {NAMES[narrowFocus]}</span>
        {!reduced && (
          <button type="button" className="fs-toggle" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
            Pause
          </button>
        )}
      </div>
    </div>
  )
}
