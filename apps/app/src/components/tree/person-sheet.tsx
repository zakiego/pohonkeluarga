import { useId, useMemo, useState, type ReactNode } from "react"
import { CopyIcon, EllipsisIcon, GripVerticalIcon, HeartIcon, Link2OffIcon, PencilIcon, PlusIcon, RouteIcon, Trash2Icon, UserRoundPlusIcon, UsersRoundIcon } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { PersonAvatar } from "@/components/person-avatar"
import { SortableHandle, SortableItem, SortableList } from "@/components/sortable-list"
import { usePersonName } from "@/components/person-name"
import { Button, buttonVariants } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { toast } from "@/components/ui/toast"
import { useIsNarrow } from "@/hooks/use-is-narrow"
import { useT } from "@/i18n/context"
import { childIds, parentIds, partnerIds, siblingIds } from "@/lib/family"
import { childrenInOrder, eldestFirstIds } from "@/lib/age"
import { kinshipFrom, kinshipKey } from "@/lib/kinship"
import { formatPartialDate } from "@/lib/partial-date"
import { extraNicknames, isUnnamed, lifespan, type PersonView } from "@/lib/person"
import type { Family } from "./family"
import type { LinkTarget } from "./link-form"
import type { RelativeType } from "./relative-dialog"

const reorderKeys = {
  grab: "person.reorderGrab",
  move: "person.reorderMove",
  drop: "person.reorderDrop",
  cancel: "person.reorderCancel",
} as const

export type LinkRef = { kind: "parent"; id: string } | { kind: "partner"; id: string }

type Props = {
  family: Family
  personId: string | null
  focusId: string | null
  // The other end of the connection on screen, if one is.
  connectedId?: string | null
  canEdit: boolean
  onClose: () => void
  onOpen: (id: string) => void
  onFocus: (id: string) => void
  // Shows how this person is related to the focus. On the focus, picks the
  // other person first.
  onConnect: (id: string) => void
  onEdit: (person: PersonView) => void
  onAddRelative: (type: RelativeType, personId: string) => void
  onEditLink: (target: LinkTarget) => void
  onRemoveLink: (link: LinkRef) => Promise<void>
  onDelete: (person: PersonView) => Promise<void>
  // A parent's children in their new order, eldest first.
  onReorderChildren: (personId: string, childIds: string[]) => Promise<void>
}

// A person's details: a side sheet on a wide screen, a drawer you can swipe
// down on a phone.
export function PersonSheet(props: Props) {
  const narrow = useIsNarrow()
  const person = props.personId ? props.family.byId.get(props.personId) : undefined
  const { t } = useT()
  const nameOf = usePersonName()
  const nicknames = person ? extraNicknames(person) : []
  const subtitle = person ? (nicknames.length ? nicknames.map((n) => `“${n}”`).join(", ") : lifespan(person)) : ""
  // The sheet leaves room on the right for its close button; the drawer has none.
  const header = (Title: typeof SheetTitle, Description: typeof SheetDescription, room = "") =>
    person && (
      <div className={`flex items-center gap-3 ${room}`}>
        <PersonAvatar person={person} className="size-12 text-sm" />
        <div className="min-w-0 flex-1">
          <Title className="break-words">{nameOf(person)}</Title>
          <Description>{subtitle || (person.name.trim() || isUnnamed(person) ? t("common.unknown") : t("person.fullNameUnknown"))}</Description>
        </div>
        <PersonMenu id={person.id} />
      </div>
    )

  if (narrow) {
    return (
      <Drawer open={Boolean(person)} onOpenChange={(open) => !open && props.onClose()} showSwipeHandle>
        <DrawerContent>
          <DrawerHeader className="pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left">{header(DrawerTitle, DrawerDescription)}</DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            {person && <PersonDetails {...props} person={person} />}
          </div>
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Sheet open={Boolean(person)} onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent side="right" className="gap-0 overflow-y-auto">
        <SheetHeader>{header(SheetTitle, SheetDescription, "pr-10")}</SheetHeader>
        {person && <PersonDetails {...props} person={person} />}
      </SheetContent>
    </Sheet>
  )
}

function PersonDetails({
  family,
  person,
  focusId,
  connectedId,
  canEdit,
  onOpen,
  onFocus,
  onConnect,
  onEdit,
  onAddRelative,
  onEditLink,
  onRemoveLink,
  onDelete,
  onReorderChildren,
}: Props & { person: PersonView }) {
  const { t, locale } = useT()
  const nameOf = usePersonName()
  const [confirmDelete, setConfirmDelete] = useState(false)
  // The last link asked about stays in state, so the dialog text doesn't go
  // blank while it animates out.
  const [removing, setRemoving] = useState<{ ref: LinkRef; name: string } | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)
  const hintId = useId()
  const kin = useMemo(() => kinshipFrom(family.index, family.people, person.id), [family, person])

  // Each relative with the link that ties them to this person, so an editor
  // can remove that one link.
  const groups = useMemo(() => {
    const parentLink = (parentId: string, childId: string) =>
      (family.index.parentsOf.get(childId) ?? []).find((l) => l.parentId === parentId)
    const partnerLink = (other: string) =>
      (family.index.partnersOf.get(person.id) ?? []).find((p) => p.personAId === other || p.personBId === other)
    const eldest = (ids: string[]) => eldestFirstIds(family.index, ids, family.byId)
    const kindNote = (kind: string) => (kind === "biological" ? null : t(`relation.${kind as "adopted" | "step"}`))
    type Row = { ref: LinkRef; note: string | null; edit: LinkTarget }
    const rows = (ids: string[], link: (id: string, name: string) => Row | null) =>
      ids.flatMap((id) => {
        const relative = family.byId.get(id)
        return relative ? [{ relative, ...(link(id, nameOf(relative)) ?? { ref: null, note: null, edit: null }) }] : []
      })
    return [
      {
        title: t("person.parents"),
        rows: rows(parentIds(family.index, person.id), (id, name) => {
          const l = parentLink(id, person.id)
          return l ? { ref: { kind: "parent", id: l.id }, note: kindNote(l.kind), edit: { kind: "parent", link: l, name } } : null
        }),
      },
      {
        title: t("person.partners"),
        rows: rows(partnerIds(family.index, person.id), (id, name) => {
          const p = partnerLink(id)
          if (!p) return null
          const since = formatPartialDate(p.startDate, locale)
          const until = formatPartialDate(p.endDate, locale)
          const note = p.endReason
            ? [t(`relation.${p.endReason as "divorced" | "widowed"}`), since && until ? `${since}–${until}` : until].filter(Boolean).join(" ")
            : since
              ? t("person.married", { date: since })
              : null
          return { ref: { kind: "partner", id: p.id }, note, edit: { kind: "partner", partnership: p, name } }
        }),
      },
      {
        title: t("person.children"),
        sortable: true,
        rows: rows(childrenInOrder(family.index, childIds(family.index, person.id), family.byId), (id, name) => {
          const l = parentLink(person.id, id)
          return l ? { ref: { kind: "parent", id: l.id }, note: kindNote(l.kind), edit: { kind: "parent", link: l, name } } : null
        }),
      },
      { title: t("person.siblings"), rows: rows(siblingIds(family.index, person.id, eldest), () => null) },
    ].filter((g) => g.rows.length > 0)
  }, [family, person, t, locale, nameOf])

  const born = formatPartialDate(person.birthDate, locale)
  const died = formatPartialDate(person.deathDate, locale)
  const facts = [
    born || person.birthPlace ? `${t("person.birth")} ${[born, person.birthPlace].filter(Boolean).join(", ")}` : null,
    person.birthOrder ? t("person.birthOrderFact", { order: person.birthOrder }) : null,
    person.deceased ? `${t("person.death")} ${[died, person.deathPlace].filter(Boolean).join(", ") || "?"}` : null,
  ].filter((fact): fact is string => Boolean(fact))

  type GroupRow = (typeof groups)[number]["rows"][number]
  // One relative: tap to open them, and the link menu for an editor. A child
  // shows their place (Anak ke-) as a number.
  const relativeRow = ({ relative, ref, note, edit }: GroupRow, number?: number) => {
    const k = kin.get(relative.id)
    const label = k && k !== "self" ? t(kinshipKey(k, relative.gender)) : null
    return (
      <>
        <Item size="sm" className="min-w-0 flex-1 px-2 py-1.5 hover:bg-muted" render={<button type="button" onClick={() => onOpen(relative.id)} />}>
          {number !== undefined && <span className="min-w-4 text-right text-xs text-muted-foreground tabular-nums">{number}</span>}
          <ItemMedia>
            <PersonAvatar person={relative} className="size-7 text-[10px]" />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="max-w-full truncate">{nameOf(relative)}</ItemTitle>
            <ItemDescription className="truncate">{[label, note, lifespan(relative)].filter(Boolean).join(" · ")}</ItemDescription>
          </ItemContent>
        </Item>
        {canEdit && ref && edit && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`${t("common.more")}: ${nameOf(relative)}`} />}>
              <EllipsisIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => onEditLink(edit)}>
                  <PencilIcon />
                  {t("relation.edit")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => {
                    setRemoving({ ref, name: nameOf(relative) })
                    setRemoveOpen(true)
                  }}
                >
                  <Link2OffIcon />
                  {t("relation.remove")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </>
    )
  }

  const action = (icon: ReactNode, label: string, onClick: () => void) => (
    <Button size="sm" variant="outline" onClick={onClick}>
      {icon}
      {label}
    </Button>
  )

  return (
    <>
      {(facts.length > 0 || person.notes) && (
        <div className="flex flex-col gap-1 px-4 pb-3 text-sm wrap-anywhere text-muted-foreground">
          {facts.map((fact) => (
            <p key={fact}>{fact}</p>
          ))}
          {person.notes && <p className="pt-1 whitespace-pre-line text-foreground">{person.notes}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2 px-4 pb-4">
        {person.id !== focusId && action(<UsersRoundIcon data-icon="inline-start" />, t("tree.focus"), () => onFocus(person.id))}
        {person.id !== connectedId &&
          family.people.length > 1 &&
          action(
            <RouteIcon data-icon="inline-start" />,
            person.id === focusId ? t("tree.connectionTo") : t("tree.connection"),
            () => onConnect(person.id),
          )}
        {canEdit && (
          <>
            {action(<PencilIcon data-icon="inline-start" />, t("common.edit"), () => onEdit(person))}
            {action(<UserRoundPlusIcon data-icon="inline-start" />, t("person.addParent"), () => onAddRelative("parent", person.id))}
            {action(<HeartIcon data-icon="inline-start" />, t("person.addPartner"), () => onAddRelative("partner", person.id))}
            {action(<PlusIcon data-icon="inline-start" />, t("person.addChild"), () => onAddRelative("child", person.id))}
          </>
        )}
      </div>
      <Separator />
      <div className="flex flex-col gap-5 p-4">
        {groups.map((group) => {
          // Children sort by hand once there's more than one to order.
          const sortable = canEdit && group.sortable && group.rows.length > 1
          // A viewer sees the numbers once every child has one.
          const numbered = group.sortable && group.rows.every((r) => r.relative.birthOrder)
          return (
            <section key={group.title} className="flex flex-col gap-1">
              <h3 className="px-2 text-xs font-medium text-muted-foreground">{group.title}</h3>
              {sortable ? (
                <SortableList
                  // A new person is a new list, so rows they share with the
                  // last one (a spouse's children) don't glide in.
                  key={person.id}
                  value={group.rows.map((r) => r.relative.id)}
                  onValueChange={(ids) => void onReorderChildren(person.id, ids)}
                  label={(id) => {
                    const relative = family.byId.get(id)
                    return relative ? nameOf(relative) : undefined
                  }}
                  message={(m) => t(reorderKeys[m.type], { name: m.label, position: m.position, total: m.total })}
                  aria-label={group.title}
                >
                  {(order) =>
                    order.map((id, index) => {
                      const row = group.rows.find((r) => r.relative.id === id)
                      if (!row) return null
                      return (
                        <SortableItem key={id} value={id} index={index}>
                          <SortableHandle
                            value={id}
                            aria-label={t("person.reorder", { name: nameOf(row.relative) })}
                            aria-describedby={hintId}
                            className={buttonVariants({
                              variant: "ghost",
                              size: "icon-sm",
                              className: "cursor-grab text-muted-foreground active:cursor-grabbing",
                            })}
                          >
                            <GripVerticalIcon />
                          </SortableHandle>
                          {relativeRow(row, index + 1)}
                        </SortableItem>
                      )
                    })
                  }
                </SortableList>
              ) : (
                <ItemGroup className="gap-1">
                  {group.rows.map((row, index) => (
                    <div key={row.relative.id} role="listitem" className="flex items-center gap-1">
                      {relativeRow(row, numbered ? index + 1 : undefined)}
                    </div>
                  ))}
                </ItemGroup>
              )}
            </section>
          )
        })}
        {canEdit && (
          <p id={hintId} hidden>
            {t("person.reorderHint")}
          </p>
        )}
        {canEdit && (
          <Button variant="destructive" size="sm" className="self-start" onClick={() => setConfirmDelete(true)}>
            <Trash2Icon data-icon="inline-start" />
            {t("common.delete")}
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("person.deleteTitle")}
        body={t("person.deleteConfirm", { name: nameOf(person) })}
        action={t("common.delete")}
        onConfirm={() => onDelete(person)}
      />
      <ConfirmDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        title={t("relation.remove")}
        body={removing ? t("relation.removeConfirm", { a: nameOf(person), b: removing.name }) : ""}
        action={t("relation.remove")}
        onConfirm={async () => {
          if (removing) await onRemoveLink(removing.ref)
        }}
      />
    </>
  )
}

// More actions for the person. Copy ID is for agents: every MCP tool that
// works on one person takes it as person_id.
function PersonMenu({ id }: { id: string }) {
  const { t } = useT()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="shrink-0" aria-label={t("common.more")} />}>
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(id)
                toast.success(t("person.idCopied"))
              } catch {
                toast.error(t("errors.generic"))
              }
            }}
          >
            <CopyIcon />
            {t("person.copyId")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
