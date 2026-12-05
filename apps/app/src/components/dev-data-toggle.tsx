import { useEffect, useMemo, useState } from "react"
import { useNavigate, useRouterState } from "@tanstack/react-router"

// Dev-only stress testing: `?data=worst` (and the other modes) swaps a page's
// loader data for a fixture from `lib/worst-family.ts`. The fixtures load with
// a dynamic import inside a dev check, so a production build drops them.

export const devDataModes = ["demo", "worst", "blended", "empty", "one", "huge"] as const
export type DevDataMode = (typeof devDataModes)[number]
type Fixtures = typeof import("@/lib/worst-family")

function useDevDataMode(): DevDataMode | null {
  const value = useRouterState({ select: (state) => String((state.location.search as Record<string, unknown>).data ?? "") })
  if (!import.meta.env.DEV) return null
  return (devDataModes as readonly string[]).includes(value) ? (value as DevDataMode) : null
}

// The loader data, or in development the fixture `pick` returns for the mode
// in the URL. `pick` returning null keeps the real data.
export function useDevFixture<T>(loaded: T, pick: (fixtures: Fixtures, mode: DevDataMode) => T | null): T {
  const mode = useDevDataMode()
  const [fixtures, setFixtures] = useState<Fixtures | null>(null)
  useEffect(() => {
    if (import.meta.env.DEV && mode && !fixtures) void import("@/lib/worst-family").then(setFixtures)
  }, [mode, fixtures])
  // `pick` is a new function each render; the result only changes with these.
  return useMemo(() => (mode && fixtures ? (pick(fixtures, mode) ?? loaded) : loaded), [loaded, mode, fixtures])
}

const labels: Record<DevDataMode | "real", string> = {
  real: "Real",
  demo: "Demo data",
  worst: "Worst case",
  blended: "Blended family",
  empty: "Empty",
  one: "One",
  huge: "1,000 rows",
}

// A plain segmented switch pinned to the bottom center. It's chrome for
// stress-testing, not part of the design, so it stays neutral on purpose.
export function DevDataToggle({ modes = devDataModes }: { modes?: readonly DevDataMode[] }) {
  const mode = useDevDataMode()
  const navigate = useNavigate()
  if (!import.meta.env.DEV) return null
  const options = ["real", ...modes] as const
  return (
    <div
      role="radiogroup"
      aria-label="Data"
      className="fixed bottom-16 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 gap-0.5 overflow-x-auto rounded-full bg-neutral-200 p-0.5 font-sans text-xs text-neutral-700 shadow-sm"
    >
      {options.map((option) => {
        const active = (mode ?? "real") === option
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={active}
            className={`shrink-0 rounded-full px-2.5 py-1 whitespace-nowrap ${active ? "bg-white text-neutral-900 shadow-xs" : ""}`}
            onClick={() =>
              void navigate({
                to: ".",
                replace: true,
                search: ((prev: Record<string, unknown>) => ({ ...prev, data: option === "real" ? undefined : option })) as never,
              })
            }
          >
            {labels[option]}
          </button>
        )
      })}
    </div>
  )
}
