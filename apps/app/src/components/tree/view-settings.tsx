import { useLayoutEffect, useState, type ReactNode } from "react"
import { SlidersHorizontalIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field"
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useIsNarrow } from "@/hooks/use-is-narrow"
import { useT } from "@/i18n/context"
import type { BranchItem } from "./branch-items"
import { defaultTreeView, generationSteps, isDefaultTreeView, parseTreeView, type TreeView } from "@/lib/tree-view"

const storageKey = "pohonkeluarga.treeView"

// The viewer's saved view. It starts at the default on the server and on the
// first render, then reads the browser's copy, so hydration never mismatches.
// The read happens before the browser paints, and `loaded` turns true with it,
// so the tree can wait for the view it will really show.
// Storage can be blocked (private windows), which just means nothing is kept.
export function useTreeView(): [TreeView, (next: TreeView) => void, boolean] {
  const [view, setView] = useState(defaultTreeView)
  const [loaded, setLoaded] = useState(false)
  useLayoutEffect(() => {
    try {
      setView(parseTreeView(window.localStorage.getItem(storageKey)))
    } catch {
      // Keep the default.
    }
    setLoaded(true)
  }, [])
  const save = (next: TreeView) => {
    setView(next)
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Keep it for this visit only.
    }
  }
  return [view, save, loaded]
}

const stepKey = (step: number | null) => (step === null ? "all" : String(step))
const fromKey = (key: string | undefined, current: number | null) =>
  key === undefined ? current : key === "all" ? null : Number(key)

type Props = {
  view: TreeView
  onChange: (next: TreeView) => void
  // The sides of the family to switch between, shown when there's a choice.
  branches: BranchItem[]
  // A branch's top person, or BOTH_SIDES.
  branch: string
  onBranchChange: (branch: string) => void
}

// The View button on the canvas. A popover on a wide screen, a bottom sheet
// on a phone so every control sits within thumb reach.
export function ViewSettings(props: Props) {
  const { view, onChange, branches, branch } = props
  const { t } = useT()
  const narrow = useIsNarrow()
  const current = branches.length > 1 ? branches.find((b) => b.value === branch) : undefined
  const changed = !isDefaultTreeView(view)

  const trigger = (
    <Button
      variant="outline"
      size="sm"
      className="relative max-w-full bg-card shadow-xs dark:bg-card"
      aria-label={[current ? `${t("tree.view")}: ${current.short}` : t("tree.view"), changed && t("tree.viewChanged")]
        .filter(Boolean)
        .join(", ")}
    />
  )
  const triggerContent = (
    <>
      <SlidersHorizontalIcon />
      {current ? (
        <span className="max-w-48 truncate">{current.short}</span>
      ) : (
        <span className="hidden sm:inline">{t("tree.view")}</span>
      )}
      {changed && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary ring-2 ring-background" />}
    </>
  )
  // Reset stays in place when there's nothing to undo, so pressing it never
  // drops keyboard focus out of the panel.
  const reset = (
    <Button
      variant="ghost"
      size={narrow ? "sm" : "xs"}
      aria-disabled={!changed}
      // Out of the tab order while there's nothing to undo, so opening the
      // panel never lands on it.
      tabIndex={changed ? undefined : -1}
      className="-my-1 -mr-1.5 text-muted-foreground aria-disabled:pointer-events-none aria-disabled:opacity-50"
      onClick={changed ? () => onChange(defaultTreeView) : undefined}
    >
      {t("tree.reset")}
    </Button>
  )

  if (narrow) {
    return (
      <Drawer showSwipeHandle>
        <DrawerTrigger render={trigger}>{triggerContent}</DrawerTrigger>
        <DrawerContent initialFocus="content">
          <DrawerHeader className="flex-row items-center justify-between pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left">
            <DrawerTitle>{t("tree.view")}</DrawerTitle>
            {reset}
          </DrawerHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <Controls {...props} />
          </div>
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Popover>
      <PopoverTrigger render={trigger}>{triggerContent}</PopoverTrigger>
      <PopoverContent align="start" className="max-h-(--available-height) w-80 gap-4 overflow-y-auto p-4">
        <PopoverHeader className="flex-row items-center justify-between">
          <PopoverTitle>{t("tree.view")}</PopoverTitle>
          {reset}
        </PopoverHeader>
        <Controls {...props} />
      </PopoverContent>
    </Popover>
  )
}

function Controls({ view, onChange, branches, branch, onBranchChange }: Props) {
  const { t } = useT()
  const set = <K extends keyof TreeView>(key: K, value: TreeView[K]) => onChange({ ...view, [key]: value })

  const generations = (key: "above" | "below", label: string) => (
    <Field orientation="horizontal" className="justify-between">
      <FieldLabel id={`tree-view-${key}`}>{label}</FieldLabel>
      <Segmented
        labelledBy={`tree-view-generations tree-view-${key}`}
        value={stepKey(view[key])}
        onChange={(next) => set(key, fromKey(next, view[key]))}
        items={generationSteps.map((step) => ({ value: stepKey(step), label: step === null ? t("tree.all") : String(step) }))}
      />
    </Field>
  )

  const toggle = (key: "formerPartners" | "kinLabels" | "years", label: string) => (
    <Field orientation="horizontal">
      <FieldLabel htmlFor={`tree-view-${key}`}>{label}</FieldLabel>
      <Switch id={`tree-view-${key}`} checked={view[key]} onCheckedChange={(checked: boolean) => set(key, checked)} />
    </Field>
  )

  return (
    <FieldGroup className="gap-4">
      {branches.length > 1 && (
        <>
          <FieldSet>
            <FieldLegend id="tree-view-branch" variant="label">
              {t("tree.branch")}
            </FieldLegend>
            <RadioGroup aria-labelledby="tree-view-branch" value={branch} onValueChange={(next: string | null) => next && onBranchChange(next)} className="gap-1.5">
              {branches.map((item) => (
                <FieldLabel key={item.value} htmlFor={`tree-branch-${item.value}`} className="min-w-0">
                  <Field orientation="horizontal">
                    <FieldContent className="min-w-0 flex-1 gap-0">
                      <FieldTitle className="w-full min-w-0">
                        <span className="line-clamp-2 break-words">{item.label}</span>
                      </FieldTitle>
                      {/* Two lines up one parent read the same, so the one on top tells them apart. */}
                      {item.hint ? (
                        <FieldDescription className="line-clamp-2 break-words">{item.hint}</FieldDescription>
                      ) : (
                        item.short !== item.label && (
                          <FieldDescription className="line-clamp-2 break-words">{t("tree.from", { name: item.top })}</FieldDescription>
                        )
                      )}
                    </FieldContent>
                    <RadioGroupItem value={item.value} id={`tree-branch-${item.value}`} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </FieldSet>
          <FieldSeparator />
        </>
      )}
      <FieldSet className="gap-3">
        <FieldLegend id="tree-view-generations" variant="label">
          {t("tree.generations")}
        </FieldLegend>
        {generations("above", t("tree.above"))}
        {generations("below", t("tree.below"))}
      </FieldSet>
      <FieldSeparator />
      <FieldSet className="gap-3">
        <FieldLegend variant="label">{t("tree.show")}</FieldLegend>
        {toggle("kinLabels", t("tree.kinLabels"))}
        {toggle("years", t("tree.years"))}
        {toggle("formerPartners", t("tree.formerPartners"))}
      </FieldSet>
    </FieldGroup>
  )
}

// A segmented control: the choices sit in one recessed track and the picked
// one rises as a chip, the same look as the app's tabs.
function Segmented({
  labelledBy,
  value,
  onChange,
  items,
}: {
  labelledBy: string
  value: string
  onChange: (next: string) => void
  items: { value: string; label: ReactNode }[]
}) {
  return (
    <ToggleGroup
      variant="segmented"
      spacing={0.5}
      deselectable={false}
      aria-labelledby={labelledBy}
      value={[value]}
      onValueChange={(next: string[]) => next[0] && onChange(next[0])}
      className="h-8 shrink-0 max-md:h-9"
    >
      {items.map((item) => (
        <ToggleGroupItem key={item.value} value={item.value} className="h-full min-w-9 px-2 tabular-nums">
          {item.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
