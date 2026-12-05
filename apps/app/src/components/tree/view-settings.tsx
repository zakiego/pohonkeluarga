import { useEffect, useState } from "react"
import { SlidersHorizontalIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useT } from "@/i18n/context"
import type { BranchItem } from "./branch-items"
import { defaultTreeView, generationSteps, isDefaultTreeView, parseTreeView, type TreeView } from "@/lib/tree-view"

const storageKey = "pohonkeluarga.treeView"

// The viewer's saved view. It starts at the default on the server and on the
// first render, then reads the browser's copy, so hydration never mismatches.
// Storage can be blocked (private windows), which just means nothing is kept.
export function useTreeView(): [TreeView, (next: TreeView) => void] {
  const [view, setView] = useState(defaultTreeView)
  useEffect(() => {
    try {
      setView(parseTreeView(window.localStorage.getItem(storageKey)))
    } catch {
      // Keep the default.
    }
  }, [])
  const save = (next: TreeView) => {
    setView(next)
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Keep it for this visit only.
    }
  }
  return [view, save]
}

const stepKey = (step: number | null) => (step === null ? "all" : String(step))
const fromKey = (key: string | undefined, current: number | null) =>
  key === undefined ? current : key === "all" ? null : Number(key)

export function ViewSettings({
  view,
  onChange,
  branches,
  branch,
  onBranchChange,
}: {
  view: TreeView
  onChange: (next: TreeView) => void
  // The sides of the family to switch between, shown when there's a choice.
  branches: BranchItem[]
  branch: string
  onBranchChange: (rootId: string) => void
}) {
  const { t } = useT()
  const current = branches.length > 1 ? branches.find((b) => b.value === branch) : undefined
  const set = <K extends keyof TreeView>(key: K, value: TreeView[K]) => onChange({ ...view, [key]: value })

  const generations = (key: "above" | "below", label: string) => (
    <FieldSet>
      <FieldLegend variant="label">{label}</FieldLegend>
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        className="w-full"
        aria-label={label}
        value={[stepKey(view[key])]}
        onValueChange={(next: string[]) => set(key, fromKey(next[0], view[key]))}
      >
        {generationSteps.map((step) => (
          <ToggleGroupItem key={stepKey(step)} value={stepKey(step)} className="flex-1">
            {step === null ? t("tree.all") : step}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldSet>
  )

  const toggle = (key: "formerPartners" | "kinLabels" | "years", label: string) => (
    <Field orientation="horizontal">
      <FieldLabel htmlFor={`tree-view-${key}`} className="font-normal">
        {label}
      </FieldLabel>
      <Switch id={`tree-view-${key}`} checked={view[key]} onCheckedChange={(checked: boolean) => set(key, checked)} />
    </Field>
  )

  const changed = !isDefaultTreeView(view)

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="outline" size="sm" className="relative bg-card shadow-xs dark:bg-card" aria-label={current ? `${t("tree.view")}: ${current.label}` : t("tree.view")} />}
      >
        <SlidersHorizontalIcon />
        {current ? (
          <span className="max-w-48 truncate">{current.label}</span>
        ) : (
          <span className="hidden sm:inline">{t("tree.view")}</span>
        )}
        {changed && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary" />}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-1.5rem)] gap-4">
        <PopoverHeader className="flex-row items-center justify-between">
          <PopoverTitle>{t("tree.view")}</PopoverTitle>
          {changed && (
            <Button variant="ghost" size="xs" className="-my-1" onClick={() => onChange(defaultTreeView)}>
              {t("tree.reset")}
            </Button>
          )}
        </PopoverHeader>
        <FieldGroup className="gap-4">
          {branches.length > 1 && (
            <FieldSet>
              <FieldLegend variant="label">{t("tree.branch")}</FieldLegend>
              <ToggleGroup
                variant="outline"
                size="sm"
                spacing={0}
                orientation="vertical"
                className="w-full"
                aria-label={t("tree.branch")}
                value={[branch]}
                onValueChange={(next: string[]) => next[0] && onBranchChange(next[0])}
              >
                {branches.map((item) => (
                  <ToggleGroupItem key={item.value} value={item.value} className="w-full justify-start">
                    <span className="truncate">{item.label}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </FieldSet>
          )}
          {generations("above", t("tree.above"))}
          {generations("below", t("tree.below"))}
          <div className="flex flex-col gap-3">
            {toggle("kinLabels", t("tree.kinLabels"))}
            {toggle("years", t("tree.years"))}
            {toggle("formerPartners", t("tree.formerPartners"))}
          </div>
        </FieldGroup>
      </PopoverContent>
    </Popover>
  )
}
