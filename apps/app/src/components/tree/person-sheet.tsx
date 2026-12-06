import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { CopyIcon, EllipsisIcon, GripVerticalIcon, Link2Icon, Link2OffIcon, PencilIcon, PlusIcon, RouteIcon, Trash2Icon, UsersRoundIcon, XIcon } from "lucide-react"
import { cn } from "cn"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { PersonAvatar } from "@/components/person-avatar"
import { SortableHandle, SortableItem, SortableList } from "@/components/sortable-list"
import { usePersonName } from "@/components/person-name"
import { Button, buttonVariants } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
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

const addKeys = { parent: "person.addParent", partner: "person.addPartner", child: "person.addChild" } as const

// A row's menu waits for a hover on a mouse, so a list of relatives isn't a
// column of dots. On a touch screen there's no hover, so it always shows.
const revealOnHover =
  "transition-[color,background-color] pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:group-focus-within/row:opacity-100 aria-expanded:opacity-100"

// One look for a relative row and the Add row under them, with feedback on a tap.
const rowClass = "min-w-0 flex-1 px-2 py-1.5 hover:bg-muted active:bg-muted"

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
  const [confirmDelete, setConfirmDelete] = useState(false)
  const nicknames = person ? extraNicknames(person) : []
  const subtitle = person ? (nicknames.length ? nicknames.map((n) => `“${n}”`).join(", ") : lifespan(person)) : ""
  // The menu and the close button sit side by side in the top corner, the
  // same size and on one line. The drawer closes with a swipe, so it has no
  // close button.
  const header = (Title: typeof SheetTitle, Description: typeof SheetDescription, close?: ReactNode) =>
    person && (
      <div className="flex items-start gap-3">
        <PersonAvatar person={person} className="size-12 text-sm" />
        <div className="min-w-0 flex-1 self-center">
          <Title className="break-words">{nameOf(person)}</Title>
          <Description>{subtitle || (person.name.trim() || isUnnamed(person) ? t("common.unknown") : t("person.fullNameUnknown"))}</Description>
        </div>
        <div className="-mt-1 -mr-1 flex shrink-0 items-center gap-1">
          <PersonMenu id={person.id} onDelete={props.canEdit ? () => setConfirmDelete(true) : undefined} />
          {close}
        </div>
      </div>
    )
  const deleteDialog = person && (
    <ConfirmDialog
      open={confirmDelete}
      onOpenChange={setConfirmDelete}
      title={t("person.deleteTitle")}
      body={t("person.deleteConfirm", { name: nameOf(person) })}
      action={t("common.delete")}
      onConfirm={() => props.onDelete(person)}
    />
  )

  // Focus goes to the panel itself, not its first button, so opening it
  // doesn't light up the menu button as if it were picked.
  if (narrow) {
    return (
      <>
        <Drawer open={Boolean(person)} onOpenChange={(open) => !open && props.onClose()} showSwipeHandle>
          <DrawerContent initialFocus="content">
            <DrawerHeader className="pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left">{header(DrawerTitle, DrawerDescription)}</DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
              {person && <PersonDetails {...props} person={person} />}
            </div>
          </DrawerContent>
        </Drawer>
        {deleteDialog}
      </>
    )
  }
  return (
    <>
      <Sheet open={Boolean(person)} onOpenChange={(open) => !open && props.onClose()}>
        <SheetContent side="right" initialFocus="content" showCloseButton={false} className="gap-0 overflow-y-auto overscroll-contain outline-none">
          <SheetHeader>
            {header(
              SheetTitle,
              SheetDescription,
              <SheetClose render={<Button variant="ghost" size="icon-sm" aria-label={t("common.close")} />}>
                <XIcon />
              </SheetClose>,
            )}
          </SheetHeader>
          {person && <PersonDetails {...props} person={person} />}
        </SheetContent>
      </Sheet>
      {deleteDialog}
    </>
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
  onReorderChildren,
}: Props & { person: PersonView }) {
  const { t, locale } = useT()
  const nameOf = usePersonName()
  // The last link asked about stays in state, so the dialog text doesn't go
  // blank while it animates out.
  const [removing, setRemoving] = useState<{ ref: LinkRef; name: string } | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)
  const hintId = useId()
  const kin = useMemo(() => kinshipFrom(family.index, family.people, person.id), [family, person])

  // Each relative with the link that ties them to this person, so an editor
  // can remove that one link. A group an editor can add to shows even when
  // it's empty, with its Add row.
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
    const parents = rows(parentIds(family.index, person.id), (id, name) => {
      const l = parentLink(id, person.id)
      return l ? { ref: { kind: "parent", id: l.id }, note: kindNote(l.kind), edit: { kind: "parent", link: l, name } } : null
    })
    const groups: { title: string; rows: typeof parents; add?: RelativeType; sortable?: boolean }[] = [
      { title: t("person.parents"), rows: parents, add: "parent" },
      {
        title: t("person.partners"),
        add: "partner",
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
        add: "child",
        sortable: true,
        rows: rows(childrenInOrder(family.index, childIds(family.index, person.id), family.byId), (id, name) => {
          const l = parentLink(person.id, id)
          return l ? { ref: { kind: "parent", id: l.id }, note: kindNote(l.kind), edit: { kind: "parent", link: l, name } } : null
        }),
      },
      { title: t("person.siblings"), rows: rows(siblingIds(family.index, person.id, eldest), () => null) },
    ]
    return groups.filter((g) => g.rows.length > 0 || (canEdit && g.add))
  }, [family, person, t, locale, nameOf, canEdit])

  const born = formatPartialDate(person.birthDate, locale)
  const died = formatPartialDate(person.deathDate, locale)
  const facts = [
    born || person.birthPlace ? { label: t("person.birth"), value: [born, person.birthPlace].filter(Boolean).join(", ") } : null,
    person.birthOrder ? { label: t("person.birthOrderLabel"), value: String(person.birthOrder) } : null,
    person.deceased ? { label: t("person.death"), value: [died, person.deathPlace].filter(Boolean).join(", ") || "?" } : null,
  ].filter((fact) => fact !== null)

  type GroupRow = (typeof groups)[number]["rows"][number]
  // One relative: tap to open them, and the link menu for an editor. Who they
  // are comes first (what to call them, their years), then how they're tied.
  const relativeRow = ({ relative, ref, note, edit }: GroupRow) => {
    const k = kin.get(relative.id)
    const label = k && k !== "self" ? t(kinshipKey(k, relative.gender)) : null
    // "?–?" says nothing the gray avatar doesn't already.
    const years = lifespan(relative)
    return (
      <>
        <Item size="sm" className={rowClass} render={<button type="button" onClick={() => onOpen(relative.id)} />}>
          <ItemMedia>
            <PersonAvatar person={relative} className="size-8 text-[11px]" />
          </ItemMedia>
          <ItemContent className="min-w-0 gap-0">
            <ItemTitle className="max-w-full">
              <span className="truncate">{nameOf(relative)}</span>
            </ItemTitle>
            <ItemDescription className="truncate text-[13px]">
              {[label, years === "?–?" ? null : years, note].filter(Boolean).join(" · ")}
            </ItemDescription>
          </ItemContent>
        </Item>
        {canEdit && ref && edit && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon-sm" className={revealOnHover} aria-label={`${t("common.more")}: ${nameOf(relative)}`} />}
            >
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

  // The last row of a group an editor can add to, shaped like a relative so
  // it reads as "one more here".
  const addRow = (type: RelativeType) => (
    <Item
      size="sm"
      className={cn(rowClass, "text-muted-foreground hover:text-foreground")}
      render={<button type="button" onClick={() => onAddRelative(type, person.id)} />}
    >
      <ItemMedia className="size-8 rounded-full border border-dashed border-border">
        <PlusIcon className="size-4" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="font-normal">{t(addKeys[type])}</ItemTitle>
      </ItemContent>
    </Item>
  )

  const showFocus = person.id !== focusId
  const showConnect = person.id !== connectedId && family.people.length > 1
  return (
    <>
      {(facts.length > 0 || person.notes) && (
        <div className="flex flex-col gap-2 px-4 pb-4 text-sm">
          {facts.length > 0 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {facts.map((fact) => (
                <div key={fact.label} className="contents">
                  <dt className="text-muted-foreground">{fact.label}</dt>
                  <dd className="wrap-anywhere">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {person.notes && <Notes key={`${person.id}:${person.notes}`} text={person.notes} />}
        </div>
      )}
      {(showFocus || showConnect || canEdit) && (
        <div className="flex flex-wrap gap-2 px-4 pb-4">
          {showFocus && (
            <Button size="sm" variant="outline" onClick={() => onFocus(person.id)}>
              <UsersRoundIcon data-icon="inline-start" />
              {t("tree.focus")}
            </Button>
          )}
          {showConnect && (
            <Button size="sm" variant="outline" onClick={() => onConnect(person.id)}>
              <RouteIcon data-icon="inline-start" />
              {person.id === focusId ? t("tree.connectionTo") : t("tree.connection")}
            </Button>
          )}
          {canEdit && (
            <Button size="sm" variant="outline" onClick={() => onEdit(person)}>
              <PencilIcon data-icon="inline-start" />
              {t("common.edit")}
            </Button>
          )}
        </div>
      )}
      {groups.length > 0 && <Separator />}
      <div className={cn("flex flex-col gap-5 px-2", groups.length > 0 && "py-4")}>
        {groups.map((group) => {
          // Children sort by hand once there's more than one to order.
          const sortable = canEdit && group.sortable && group.rows.length > 1
          // A viewer sees the numbers once every child has one.
          const numbered = group.sortable && group.rows.length > 0 && group.rows.every((r) => r.relative.birthOrder)
          return (
            <section key={group.title} className="flex flex-col gap-0.5">
              <h3 className="flex items-baseline gap-1.5 px-2 pb-1 text-xs font-medium text-muted-foreground">
                {group.title}
                {group.rows.length > 0 && <span className="tabular-nums">{group.rows.length}</span>}
              </h3>
              {sortable ? (
                <SortableList
                  // A new person is a new list, so rows they share with the
                  // last one (a spouse's children) don't glide in.
                  key={person.id}
                  className="gap-0.5"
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
                        <SortableItem key={id} value={id} index={index} className="group/row gap-0.5">
                          {/* The child's number is also the grip: a mouse sees
                              the grip on hover, a finger sees both. */}
                          <SortableHandle
                            value={id}
                            aria-label={`${t("person.reorder", { name: nameOf(row.relative) })}, ${index + 1}`}
                            aria-describedby={hintId}
                            className={cn(
                              buttonVariants({ variant: "ghost", size: "icon" }),
                              "group/handle cursor-grab gap-0.5 text-xs text-muted-foreground tabular-nums active:cursor-grabbing",
                            )}
                          >
                            <span className="pointer-fine:group-hover/row:hidden pointer-fine:group-focus-visible/handle:hidden">{index + 1}</span>
                            <GripVerticalIcon className="pointer-fine:hidden pointer-fine:group-hover/row:block pointer-fine:group-focus-visible/handle:block" />
                          </SortableHandle>
                          {relativeRow(row)}
                        </SortableItem>
                      )
                    })
                  }
                </SortableList>
              ) : (
                group.rows.length > 0 && (
                  <ItemGroup className="gap-0.5 has-data-[size=sm]:gap-0.5">
                    {group.rows.map((row) => (
                      <div key={row.relative.id} role="listitem" className="group/row flex items-center gap-0.5">
                        {numbered && (
                          <span className="w-8 shrink-0 text-center text-xs text-muted-foreground tabular-nums">{row.relative.birthOrder}</span>
                        )}
                        {relativeRow(row)}
                      </div>
                    ))}
                  </ItemGroup>
                )
              )}
              {canEdit && group.add && (
                // Lines up with the children's avatars, past their numbers.
                <div className="flex gap-0.5">
                  {(sortable || numbered) && <span className="w-8 shrink-0" />}
                  {addRow(group.add)}
                </div>
              )}
            </section>
          )
        })}
        {canEdit && (
          <p id={hintId} hidden>
            {t("person.reorderHint")}
          </p>
        )}
      </div>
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

// Long notes fold to four lines, so the relatives below stay in reach.
function Notes({ text }: { text: string }) {
  const { t } = useT()
  const ref = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  // Measured while folded, since how many lines a note takes depends on the
  // width it gets.
  const [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || open) return
    const check = () => setLong(el.scrollHeight > el.clientHeight + 1)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text, open])
  return (
    <div className="flex flex-col items-start gap-1">
      <p ref={ref} className={cn("whitespace-pre-line wrap-anywhere", !open && "line-clamp-4")}>
        {text}
      </p>
      {long && (
        <Button variant="ghost" size="xs" className="-ml-2" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t("person.notesLess") : t("person.notesMore")}
        </Button>
      )}
    </div>
  )
}

const copy = async (text: string, done: string, failed: string) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(done)
  } catch {
    toast.error(failed)
  }
}

// More actions for the person. Copy link opens the tree centered on them,
// with no saved pan or zoom, so it lands right on any screen. Copy ID is for
// agents: every MCP tool that works on one person takes it as person_id.
function PersonMenu({ id, onDelete }: { id: string; onDelete?: () => void }) {
  const { t } = useT()
  const link = () => {
    const url = new URL(window.location.pathname, window.location.origin)
    url.searchParams.set("focus", id)
    return url.toString()
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="shrink-0" aria-label={t("common.more")} />}>
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => copy(link(), t("person.linkCopied"), t("errors.generic"))}>
            <Link2Icon />
            {t("person.copyLink")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => copy(id, t("person.idCopied"), t("errors.generic"))}>
            <CopyIcon />
            {t("person.copyId")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {onDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2Icon />
                {t("common.delete")}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
