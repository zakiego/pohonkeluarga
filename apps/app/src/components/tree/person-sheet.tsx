import { useEffect, useMemo, useState } from "react"
import { HeartIcon, PencilIcon, PlusIcon, Trash2Icon, UserRoundPlusIcon, UsersRoundIcon, XIcon } from "lucide-react"
import { PersonAvatar } from "@/components/person-avatar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/context"
import { childIds, parentIds, partnerIds, siblingIds } from "@/lib/family"
import { kinshipFrom, kinshipKey } from "@/lib/kinship"
import { formatPartialDate } from "@/lib/partial-date"
import { lifespan, type PersonView } from "@/lib/person"
import { cn } from "@/lib/utils"
import type { Family } from "./family"
import type { RelativeType } from "./relative-dialog"

function useIsNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)")
    const update = () => setNarrow(media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])
  return narrow
}

export type LinkRef = { kind: "parent"; id: string } | { kind: "partner"; id: string }

export function PersonSheet({
  family,
  personId,
  focusId,
  canEdit,
  onClose,
  onOpen,
  onFocus,
  onEdit,
  onAddRelative,
  onRemoveLink,
  onDelete,
}: {
  family: Family
  personId: string | null
  focusId: string | null
  canEdit: boolean
  onClose: () => void
  onOpen: (id: string) => void
  onFocus: (id: string) => void
  onEdit: (person: PersonView) => void
  onAddRelative: (type: RelativeType, personId: string) => void
  onRemoveLink: (link: LinkRef) => Promise<void>
  onDelete: (person: PersonView) => Promise<void>
}) {
  const { t, locale } = useT()
  const narrow = useIsNarrow()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const person = personId ? family.byId.get(personId) : undefined
  const kin = useMemo(() => (person ? kinshipFrom(family.index, family.people, person.id) : new Map()), [family, person])

  // Each relative with the link that ties them to this person, so an editor
  // can remove that one link.
  const groups = useMemo(() => {
    if (!person) return []
    const parentLink = (parentId: string, childId: string) =>
      (family.index.parentsOf.get(childId) ?? []).find((l) => l.parentId === parentId)
    const partnerLink = (other: string) =>
      (family.index.partnersOf.get(person.id) ?? []).find((p) => p.personAId === other || p.personBId === other)
    const rows = (ids: string[], link: (id: string) => { ref: LinkRef; note: string | null } | null) =>
      ids.flatMap((id) => {
        const relative = family.byId.get(id)
        return relative ? [{ relative, ...(link(id) ?? { ref: null, note: null }) }] : []
      })
    return [
      {
        title: t("person.parents"),
        rows: rows(parentIds(family.index, person.id), (id) => {
          const l = parentLink(id, person.id)
          return l ? { ref: { kind: "parent", id: l.id }, note: l.kind === "biological" ? null : t(`relation.${l.kind as "adopted" | "step"}`) } : null
        }),
      },
      {
        title: t("person.partners"),
        rows: rows(partnerIds(family.index, person.id), (id) => {
          const p = partnerLink(id)
          if (!p) return null
          const since = formatPartialDate(p.startDate, locale)
          const note = p.endReason ? t(`relation.${p.endReason as "divorced" | "widowed"}`) : since ? t("person.married", { date: since }) : null
          return { ref: { kind: "partner", id: p.id }, note }
        }),
      },
      {
        title: t("person.children"),
        rows: rows(childIds(family.index, person.id), (id) => {
          const l = parentLink(person.id, id)
          return l ? { ref: { kind: "parent", id: l.id }, note: l.kind === "biological" ? null : t(`relation.${l.kind as "adopted" | "step"}`) } : null
        }),
      },
      { title: t("person.siblings"), rows: rows(siblingIds(family.index, person.id), () => null) },
    ].filter((g) => g.rows.length > 0)
  }, [family, person, t, locale])

  const born = person ? formatPartialDate(person.birthDate, locale) : null
  const died = person ? formatPartialDate(person.deathDate, locale) : null
  const facts = person
    ? [
        born || person.birthPlace ? `${t("person.birth")} ${[born, person.birthPlace].filter(Boolean).join(", ")}` : null,
        person.deceased ? `${t("person.death")} ${[died ?? "?", person.deathPlace].filter(Boolean).join(", ")}` : null,
      ].filter(Boolean)
    : []

  return (
    <>
      <Sheet open={Boolean(person)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          side={narrow ? "bottom" : "right"}
          className={cn("gap-0 overflow-y-auto", narrow && "max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]")}
        >
          {person && (
            <>
              <SheetHeader className="flex-row items-center gap-3 pr-12">
                <PersonAvatar person={person} className="size-12 text-sm" />
                <div className="min-w-0">
                  <SheetTitle className="text-base leading-snug break-words">{person.name}</SheetTitle>
                  <SheetDescription>{person.nickname ? `“${person.nickname}”` : lifespan(person)}</SheetDescription>
                </div>
              </SheetHeader>
              {facts.length > 0 && (
                <div className="flex flex-col gap-1 px-4 pb-3 text-sm text-muted-foreground">
                  {facts.map((fact) => (
                    <p key={fact}>{fact}</p>
                  ))}
                </div>
              )}
              {person.notes && <p className="px-4 pb-3 text-sm whitespace-pre-line">{person.notes}</p>}
              <div className="flex flex-wrap gap-2 px-4 pb-4">
                {person.id !== focusId && (
                  <Button size="sm" variant="outline" onClick={() => onFocus(person.id)}>
                    <UsersRoundIcon data-icon="inline-start" />
                    {t("tree.focus")}
                  </Button>
                )}
                {canEdit && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => onEdit(person)}>
                      <PencilIcon data-icon="inline-start" />
                      {t("common.edit")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onAddRelative("parent", person.id)}>
                      <UserRoundPlusIcon data-icon="inline-start" />
                      {t("person.addParent")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onAddRelative("partner", person.id)}>
                      <HeartIcon data-icon="inline-start" />
                      {t("person.addPartner")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onAddRelative("child", person.id)}>
                      <PlusIcon data-icon="inline-start" />
                      {t("person.addChild")}
                    </Button>
                  </>
                )}
              </div>
              <Separator />
              <div className="flex flex-col gap-5 p-4">
                {groups.map((group) => (
                  <section key={group.title} className="flex flex-col gap-1">
                    <h3 className="px-2 text-xs font-medium text-muted-foreground">{group.title}</h3>
                    {group.rows.map(({ relative, ref, note }) => {
                      const k = kin.get(relative.id)
                      const label = k && k !== "self" ? t(kinshipKey(k, relative.gender)) : null
                      return (
                        <div key={relative.id} className="group/row flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpen(relative.id)}
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            <PersonAvatar person={relative} className="size-7 text-[10px]" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{relative.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {[label, note, lifespan(relative)].filter(Boolean).join(" · ")}
                              </span>
                            </span>
                          </button>
                          {canEdit && ref && (
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={t("relation.remove")}
                                    className="text-muted-foreground"
                                    onClick={() => void onRemoveLink(ref)}
                                  />
                                }
                              >
                                <XIcon />
                              </TooltipTrigger>
                              <TooltipContent>{t("relation.remove")}</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      )
                    })}
                  </section>
                ))}
                {canEdit && (
                  <Button variant="ghost" size="sm" className="self-start text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                    <Trash2Icon data-icon="inline-start" />
                    {t("common.delete")}
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("person.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{person ? t("person.deleteConfirm", { name: person.name }) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                if (person) await onDelete(person)
                setConfirmDelete(false)
              }}
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
