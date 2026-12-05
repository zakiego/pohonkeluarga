import { useMemo, useState } from "react"
import { PersonAvatar } from "@/components/person-avatar"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useT } from "@/i18n/context"
import { childIds, parentIds, partnerIds } from "@/lib/family"
import { lifespan } from "@/lib/person"
import type { Family } from "./family"
import { PersonForm, type PersonFormValues } from "./person-form"

export type RelativeType = "parent" | "child" | "partner"

// Add a parent, child or partner to someone: a new person, or someone who is
// already in the tree.
export function RelativeDialog({
  family,
  target,
  onClose,
  onCreate,
  onLink,
}: {
  family: Family
  target: { type: RelativeType; personId: string } | null
  onClose: () => void
  onCreate: (values: PersonFormValues) => Promise<void>
  onLink: (otherId: string) => Promise<void>
}) {
  const { t } = useT()
  const [tab, setTab] = useState("new")
  const person = target ? family.byId.get(target.personId) : undefined
  const candidates = useMemo(() => {
    if (!target) return []
    const taken = new Set([
      target.personId,
      ...(target.type === "parent" ? parentIds(family.index, target.personId) : []),
      ...(target.type === "child" ? childIds(family.index, target.personId) : []),
      ...(target.type === "partner" ? partnerIds(family.index, target.personId) : []),
    ])
    return family.people.filter((p) => !taken.has(p.id))
  }, [family, target])
  const title = target
    ? t(target.type === "parent" ? "person.addParent" : target.type === "partner" ? "person.addPartner" : "person.addChild")
    : ""

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) {
          setTab("new")
          onClose()
        }
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {title}
            {person && <span className="font-normal text-muted-foreground"> · {person.nickname ?? person.name}</span>}
          </DialogTitle>
        </DialogHeader>
        <Tabs className="min-w-0" value={tab} onValueChange={(value: string | null) => value && setTab(value)}>
          {candidates.length > 0 && (
            <TabsList className="w-full">
              <TabsTrigger value="new">{t("person.createNew")}</TabsTrigger>
              <TabsTrigger value="link">{t("person.pickExisting")}</TabsTrigger>
            </TabsList>
          )}
          <TabsContent value="new" className="pt-2">
            {target && <PersonForm key={`${target.type}-${target.personId}`} submitLabel={t("common.save")} onSubmit={onCreate} />}
          </TabsContent>
          <TabsContent value="link" className="pt-2">
            <Command className="rounded-lg ring-1 ring-foreground/10">
              <CommandInput placeholder={t("person.search")} />
              <CommandList className="max-h-72">
                <CommandEmpty className="empty:py-0">{t("person.noResults")}</CommandEmpty>
                <CommandGroup>
                  {candidates.map((p) => (
                    <CommandItem key={p.id} value={`${p.name} ${p.nickname ?? ""} ${p.id}`} onSelect={() => void onLink(p.id)}>
                      <PersonAvatar person={p} className="size-6 text-[10px]" />
                      <span className="truncate">{p.name}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{lifespan(p)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
