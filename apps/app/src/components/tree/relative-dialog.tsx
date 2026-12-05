import { useMemo, useState } from "react"
import { FormSheet } from "@/components/form-sheet"
import { PersonAvatar } from "@/components/person-avatar"
import { FieldLegend, FieldSet } from "@/components/ui/field"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useT } from "@/i18n/context"
import { childIds, parentIds, partnerIds } from "@/lib/family"
import { lifespan, shortName } from "@/lib/person"
import type { Family } from "./family"
import { ParentKindToggle, PartnerStatusToggle, type ParentKind, type PartnerStatus } from "./link-form"
import { PersonForm, type PersonFormValues } from "./person-form"

export type RelativeType = "parent" | "child" | "partner"

// How the new relative is tied: a parent or child's link kind, or a
// partner's marriage status. Only the one that fits the type is used.
export type RelativeLink = { kind: ParentKind; status: PartnerStatus }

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
  onCreate: (values: PersonFormValues, link: RelativeLink) => Promise<void>
  onLink: (otherId: string, link: RelativeLink) => Promise<void>
}) {
  const { t } = useT()
  const [tab, setTab] = useState("new")
  const [link, setLink] = useState<RelativeLink>({ kind: "biological", status: "married" })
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
    <FormSheet
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) {
          setTab("new")
          setLink({ kind: "biological", status: "married" })
          onClose()
        }
      }}
      title={
        <>
          {title}
          {person && <span className="font-normal text-muted-foreground"> · {shortName(person)}</span>}
        </>
      }
    >
      {target && (
        <FieldSet className="px-4 pb-3 md:px-5">
          <FieldLegend variant="label" className="sr-only">
            {t(target.type === "partner" ? "relation.status" : "person.relationKind")}
          </FieldLegend>
          {target.type === "partner" ? (
            <PartnerStatusToggle value={link.status} onChange={(status) => setLink((v) => ({ ...v, status }))} />
          ) : (
            <ParentKindToggle value={link.kind} onChange={(kind) => setLink((v) => ({ ...v, kind }))} />
          )}
        </FieldSet>
      )}
      <Tabs value={tab} onValueChange={(value: string | null) => value && setTab(value)} className="min-h-0 min-w-0 flex-1 gap-0">
        {candidates.length > 0 && (
          <div className="px-4 pb-3 md:px-5">
            <TabsList className="w-full">
              <TabsTrigger value="new">{t("person.createNew")}</TabsTrigger>
              <TabsTrigger value="link">{t("person.pickExisting")}</TabsTrigger>
            </TabsList>
          </div>
        )}
        <TabsContent value="new" className="flex min-h-0 flex-col">
          {target && <PersonForm key={`${target.type}-${target.personId}`} submitLabel={t("common.save")} onSubmit={(values) => onCreate(values, link)} />}
        </TabsContent>
        <TabsContent value="link" className="min-h-0 overflow-y-auto px-4 pb-4 md:px-5">
          <Command className="rounded-lg ring-1 ring-foreground/10">
            <CommandInput placeholder={t("person.search")} />
            <CommandList className="max-h-72">
              <CommandEmpty className="empty:py-0">{t("person.noResults")}</CommandEmpty>
              <CommandGroup>
                {candidates.map((p) => (
                  <CommandItem key={p.id} value={p.id} keywords={p.nicknames} onSelect={() => void onLink(p.id, link)}>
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
    </FormSheet>
  )
}
