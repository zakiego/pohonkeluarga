"use client"

// A list sorted by hand. Each row has a grip: drag it with a mouse or a
// finger, or focus it and press Space, move with the arrows, Space to drop.
// Built on ui-sdk's createReorder, which also reads each step out to screen
// readers. Taps on the rest of the row stay the row's own.
import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react"
import {
  createChange,
  createReorder,
  definePrimitive,
  reorderMessage,
  type ChangeDetails,
  type ReorderDraft,
  type ReorderMessage,
  type ReorderReason,
} from "@ui-sdk/core"
import { createParts } from "@ui-sdk/react/primitive"
import { cn } from "cn"

type SortableOptions = {
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[], details: ChangeDetails<ReorderReason>) => void
  label?: (key: string) => string | undefined
  message?: (message: ReorderMessage) => string
}

const sortable = definePrimitive({
  name: "sortable-list",
  options: { value: "list", defaultValue: "list", onValueChange: "callback", label: "value", message: "value" },
  controlled: ["value"],
  state: (options: SortableOptions) => ({
    value: options.value ?? options.defaultValue ?? [],
    moving: null as ReorderDraft | null,
  }),
  sync: (options) => (options.value === undefined ? {} : { value: options.value }),
  api: (context) => {
    const change = createChange(context)
    return {
      reorder: createReorder(context, {
        slot: "item",
        key: "value",
        draft: "moving",
        set: (value, details) => change("value", value, details),
        // A copy follows the pointer above the page, so the panel's scroll
        // doesn't clip it, and holding it near an edge scrolls the panel.
        preview: true,
        createAutoScroll: { edge: 48, speed: 12 },
        label: (key) => context.options().label?.(key),
        message: (message) => context.options().message?.(message) ?? reorderMessage(message),
      }),
    }
  },
  slots: (slot) => ({
    root: slot<{}, { order: string[] }>({
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
      attrs: () => ({ role: "list" }),
    }),
    item: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        role: "listitem",
        "data-moving": part.api.reorder.moving(state, part.key) ? "" : undefined,
        "data-dragging": part.api.reorder.dragging(state, part.key) ? "" : undefined,
      }),
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        type: "button",
        "aria-pressed": String(part.api.reorder.moving(state, part.key)),
        // A finger on the grip drags the row, not the page or the drawer.
        "data-drawer-no-drag": "",
        style: "touch-action:none",
      }),
      on: {
        keydown: (event, { api, key }) => api.reorder.keydown(event, key),
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key),
      },
    }),
  }),
})

const parts = createParts(sortable, { root: "div", item: "div", handle: "button" })

type ListProps = SortableOptions &
  Omit<ComponentProps<typeof parts.Root>, "children" | "defaultValue"> & {
    children: (order: string[]) => ReactNode
  }

export function SortableList({ children, className, ...props }: ListProps) {
  return (
    <parts.Root className={cn("flex flex-col gap-1", className)} {...props}>
      {(state: { order: string[] }) => children(state.order)}
    </parts.Root>
  )
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

// How far an animation has the row shifted right now, so a new move starts
// from where the row is on screen instead of jumping.
function currentShift(el: HTMLElement): number {
  const y = getComputedStyle(el).translate.split(" ")[1]
  return y ? Number.parseFloat(y) || 0 : 0
}

// A row glides to its new place when its position in the order changes
// (FLIP on the layout position, which a running animation doesn't change).
// The position is measured after every render, so a change above the list
// doesn't make the next glide start from the wrong place.
export function SortableItem({ index, className, ...props }: ComponentProps<typeof parts.Item> & { index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<{ top: number; index: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const top = el.offsetTop
    const before = last.current
    last.current = { top, index }
    if (!before || before.index === index || before.top === top || reduceMotion()) return
    const shift = currentShift(el)
    for (const animation of el.getAnimations()) animation.cancel()
    el.animate([{ translate: `0 ${before.top + shift - top}px` }, { translate: "0 0" }], {
      duration: 200,
      easing: "cubic-bezier(0.2, 0, 0, 1)",
    })
  })
  return (
    <parts.Item
      ref={ref}
      className={cn(
        "relative flex items-center gap-1 rounded-lg bg-popover data-dragging:opacity-40 data-moving:z-10 data-moving:bg-muted",
        // The copy that follows the pointer.
        "data-drag-preview:bg-popover! data-drag-preview:shadow-lg data-drag-preview:ring-1 data-drag-preview:ring-foreground/10",
        className,
      )}
      {...props}
    />
  )
}

export const SortableHandle = parts.Handle
