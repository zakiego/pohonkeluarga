import { useEffect, useMemo, useRef, useState } from "react"
import { Link, createFileRoute, useRouter } from "@tanstack/react-router"
import { PencilIcon, PlusIcon, UsersIcon } from "lucide-react"
import { AppHeader } from "@/components/app-header"
import { FormSheet } from "@/components/form-sheet"
import { usePersonName } from "@/components/person-name"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { toast } from "@/components/ui/toast"
import { buildFamily } from "@/components/tree/family"
import { PersonForm, type PersonFormValues } from "@/components/tree/person-form"
import { PersonSheet, type LinkRef } from "@/components/tree/person-sheet"
import { LinkForm, type LinkTarget } from "@/components/tree/link-form"
import { PersonSearch } from "@/components/tree/person-search"
import { RelativeDialog, type RelativeLink, type RelativeType } from "@/components/tree/relative-dialog"
import { useBranchItems } from "@/components/tree/branch-items"
import { TreeCanvas } from "@/components/tree/tree-canvas"
import { ViewSettings, useTreeView } from "@/components/tree/view-settings"
import {
  addParentLink,
  addUnknownRelatives,
  addPartnership,
  createPerson,
  deletePerson,
  getTreeData,
  removeParentLink,
  removePartnership,
  setChildrenOrder,
  updateParentLink,
  updatePartnership,
  updatePerson,
} from "@/functions/people"
import { setRootPerson } from "@/functions/trees"
import { DevDataToggle, useDevFixture } from "@/components/dev-data-toggle"
import { useT } from "@/i18n/context"
import { BOTH_SIDES, bothSides, branchesAround } from "@/lib/branches"
import { cameraFromSearch, type Camera } from "@/lib/tree-camera"
import { defaultTreeView, viewFromSearch, viewToSearch, type TreeView, type TreeViewSearch } from "@/lib/tree-view"
import { errorKey } from "@/lib/error-message"
import type { PersonView } from "@/lib/person"

type TreeSearch = { focus?: string; branch?: string; person?: string } & TreeViewSearch & Partial<Camera>

// Drops keys set to undefined, so a cleared choice leaves the URL.
const compact = <T extends object>(search: T): T =>
  Object.fromEntries(Object.entries(search).filter(([, value]) => value !== undefined)) as T

export const Route = createFileRoute("/app/t/$treeId/")({
  // What the viewer picked, kept in the URL so a reload or a shared link opens
  // the tree the same way. `focus` is the person in the middle, `branch` the
  // side of the family by its top person, and `person` whose details are open
  // (centered on them when there's no `focus`, so a link can point at someone).
  // View settings that differ from the default ride along too, and so does
  // where the canvas is looking (x, y and zoom).
  validateSearch: (search: Record<string, unknown>): TreeSearch =>
    compact({
      ...(typeof search.focus === "string" && { focus: search.focus }),
      ...(typeof search.branch === "string" && { branch: search.branch }),
      ...(typeof search.person === "string" && { person: search.person }),
      ...viewToSearch({ ...defaultTreeView, ...viewFromSearch(search) }),
      ...cameraFromSearch(search),
    }),
  loader: ({ params }) => getTreeData({ data: { treeId: params.treeId } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `${loaderData.tree.name} · Pohon Keluarga` : "Pohon Keluarga" }] }),
  component: TreePage,
})

function TreePage() {
  const loaded = Route.useLoaderData()
  const data = useDevFixture(loaded, (fixtures, mode) => {
    const fixture = fixtures.fixtureTree(mode)
    return {
      ...loaded,
      tree: { ...loaded.tree, name: fixture.treeName, rootPersonId: null },
      people: fixture.people as unknown as typeof loaded.people,
      links: fixture.links as typeof loaded.links,
      partnerships: fixture.partnerships as typeof loaded.partnerships,
    }
  })
  const { treeId } = Route.useParams()
  const { t } = useT()
  const nameOf = usePersonName()
  const router = useRouter()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  // Birth orders from a reorder, shown at once. They stay until the tree data
  // on screen holds them, or until the save fails. The router swaps in fresh
  // data inside a transition, so dropping them as soon as the save returned
  // showed the old order for a moment.
  const [pendingOrder, setPendingOrder] = useState<Record<string, number> | null>(null)
  useEffect(() => {
    if (!pendingOrder) return
    const saved = new Map(data.people.map((p) => [p.id, p.birthOrder]))
    if (Object.entries(pendingOrder).every(([id, order]) => saved.get(id) === order)) setPendingOrder(null)
  }, [data.people, pendingOrder])
  const people = useMemo(
    () =>
      pendingOrder
        ? data.people.map((p) => (p.id in pendingOrder ? { ...p, birthOrder: pendingOrder[p.id] } : p))
        : data.people,
    [data.people, pendingOrder],
  )
  const family = useMemo(
    () => buildFamily(people as PersonView[], data.links, data.partnerships),
    [people, data.links, data.partnerships],
  )
  const canEdit = data.role !== "viewer"
  // Every choice below lives in the URL, so a reload keeps it. Replacing the
  // entry keeps the back button for leaving the tree, not undoing each tap.
  const setSearch = (patch: Partial<TreeSearch>) =>
    void navigate({ search: (prev) => compact({ ...prev, ...patch }), replace: true, resetScroll: false })
  const focusChoice = search.focus ?? search.person ?? null
  const focusId =
    (focusChoice && family.byId.has(focusChoice) ? focusChoice : null) ??
    (data.tree.rootPersonId && family.byId.has(data.tree.rootPersonId) ? data.tree.rootPersonId : null) ??
    family.people[0]?.id ??
    null
  // The viewer's saved view, with what the URL holds on top.
  const [savedView, saveView, viewLoaded] = useTreeView()
  const view = useMemo(() => ({ ...savedView, ...viewFromSearch(search) }), [savedView, search])
  const setView = (next: TreeView) => {
    saveView(next)
    setSearch(viewToSearch(next))
  }
  const branches = useMemo(
    () => (focusId ? branchesAround(family.index, focusId, view.above) : []),
    [family, focusId, view.above],
  )
  const both = useMemo(
    () => (focusId ? bothSides(family.index, focusId, branches, (id) => family.byId.get(id)?.gender) : null),
    [family, focusId, branches],
  )
  // A branch picked for someone else stays when the new focus is in it too,
  // so moving from a person to their sibling keeps the same side. Both sides
  // opens by default when there are two: the focus belongs to each side as
  // much as the other, and the single sides stay one tap away.
  const picked = branches.find((b) => b.rootId === search.branch)?.rootId
  const showBoth = both !== null && (search.branch === BOTH_SIDES || !picked)
  const rootId = picked ?? branches[0]?.rootId ?? focusId
  const branch = showBoth ? BOTH_SIDES : rootId
  const sides = useMemo(
    () =>
      showBoth && both
        ? {
            left: { rootId: both.left.rootId, viaId: both.left.viaId },
            right: { rootId: both.right.rootId, viaId: both.right.viaId },
          }
        : null,
    [showBoth, both],
  )
  const branchItems = useBranchItems(family, focusId ?? "", branches, both)
  // The focus goes in with the branch, so a reload doesn't fall back to the
  // tree's opening person, whose sides differ.
  const pickBranch = (branch: string) => setSearch({ branch, focus: focusId ?? undefined })
  const selected = search.person ?? null
  const camera = useMemo(() => cameraFromSearch(search), [search])
  // Opens or closes someone's details. The focus is pinned too: with no
  // `focus`, `person` would also move the middle of the tree.
  const setSelected = (id: string | null) => setSearch({ person: id ?? undefined, focus: focusId ?? undefined })
  // Moves the point of view to this person: the canvas centers on them and
  // kinship labels read from them.
  function centerOn(id: string) {
    // A side picked for the last person isn't this person's choice. It can
    // still match one of their sides (a husband reaches his wife's family), so
    // drop it and open their own family first.
    // The canvas glides to them and reports its new spot, so the old one goes.
    setSearch({ focus: id, branch: undefined, person: undefined, x: undefined, y: undefined, zoom: undefined })
  }
  const [editing, setEditing] = useState<PersonView | null>(null)
  const [creating, setCreating] = useState(false)
  const [relative, setRelative] = useState<{ type: RelativeType; personId: string } | null>(null)
  const [linkTarget, setLinkTarget] = useState<LinkTarget | null>(null)

  async function run<T>(action: () => Promise<T>, success?: string): Promise<{ ok: true; value: T } | { ok: false }> {
    try {
      const value = await action()
      await router.invalidate()
      if (success) toast.success(success)
      return { ok: true, value }
    } catch (error) {
      toast.error(t(errorKey(error)))
      return { ok: false }
    }
  }

  // Saves go one after another, so two quick drops land in the order made.
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  function reorderChildren(personId: string, childIds: string[]) {
    const next = Object.fromEntries(childIds.map((id, i) => [id, i + 1]))
    setPendingOrder(next)
    const save = saving.current.then(async () => {
      const saved = await run(() => setChildrenOrder({ data: { treeId, personId, childIds } }))
      if (saved.ok) return
      // A failed save may mean the children changed, so show the current ones
      // to sort again.
      await router.invalidate()
      // A newer reorder may have started meanwhile; leave that one in place.
      setPendingOrder((current) => (current === next ? null : current))
    })
    saving.current = save
    return save
  }

  const toFields = (values: PersonFormValues) => values
  // How a new relative ties to the person they're added to.
  const relationFor = (target: { type: RelativeType; personId: string }, link: RelativeLink) =>
    target.type === "partner"
      ? { ...target, endReason: link.status === "married" ? null : link.status }
      : { ...target, kind: link.kind }

  return (
    <>
      <AppHeader
        title={
          <>
            <h1 className="min-w-0 truncate text-sm font-semibold">{data.tree.name}</h1>
            <span className="hidden shrink-0 text-sm text-muted-foreground sm:inline">
              · {t("trees.people", { count: family.people.length })}
            </span>
          </>
        }
        actions={
          <>
            {focusId && (
              <PersonSearch
                family={family}
                disabled={creating || Boolean(editing) || Boolean(relative) || Boolean(linkTarget)}
                onPick={centerOn}
              />
            )}
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("sharing.title")}
              className="max-sm:size-8 max-sm:p-0!"
              render={<Link to="/app/t/$treeId/members" params={{ treeId }} />}
            >
              <UsersIcon data-icon="inline-start" />
              <span className="hidden sm:inline">{t("sharing.title")}</span>
            </Button>
            {canEdit && family.people.length > 0 && (
              <Button size="sm" aria-label={t("person.add")} className="max-sm:size-8 max-sm:p-0!" onClick={() => setCreating(true)}>
                <PlusIcon data-icon="inline-start" />
                <span className="hidden sm:inline">{t("person.add")}</span>
              </Button>
            )}
          </>
        }
      />
      <main className="relative flex min-h-0 flex-1 flex-col">
        <DevDataToggle />
        <div className="relative min-h-[calc(100dvh-3.5rem)] flex-1">
          {focusId ? (
            <TreeCanvas
              family={family}
              focusId={focusId}
              rootId={rootId!}
              sides={sides}
              display={view}
              selectedId={selected}
              camera={camera}
              onCameraChange={setSearch}
              // The saved view can change the generations drawn, which moves
              // the cards, so the canvas waits for it before its first spot.
              ready={viewLoaded}
              // A press on someone else moves the point of view to them. A
              // second press on the person in the middle opens their details.
              onPress={(id) => (id === focusId ? setSelected(id) : centerOn(id))}
              cardAction={
                canEdit
                  ? (id) => (
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              variant="outline"
                              size="icon-xs"
                              aria-label={t("tree.editPerson", { name: nameOf(family.byId.get(id)!) })}
                              className="rounded-full bg-card shadow-xs dark:bg-card"
                              // Opens the form only: the tree stays on whoever is in the middle.
                              onClick={() => setEditing(family.byId.get(id)!)}
                            />
                          }
                        >
                          <PencilIcon />
                        </TooltipTrigger>
                        <TooltipContent>{t("common.edit")}</TooltipContent>
                      </Tooltip>
                    )
                  : undefined
              }
            >
              <ViewSettings
                view={view}
                onChange={setView}
                branches={branchItems}
                branch={branch!}
                onBranchChange={pickBranch}
              />
            </TreeCanvas>
          ) : (
            <Empty className="absolute inset-0">
              <EmptyHeader>
                <EmptyTitle>{canEdit ? t("tree.emptyTitle") : t("tree.emptyViewer")}</EmptyTitle>
              </EmptyHeader>
              {canEdit && (
                <EmptyContent>
                  <Button onClick={() => setCreating(true)}>
                    <PlusIcon data-icon="inline-start" />
                    {t("person.addFirst")}
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          )}
        </div>

        <PersonSheet
          family={family}
          personId={selected}
          focusId={focusId}
          canEdit={canEdit}
          onClose={() => setSelected(null)}
          onOpen={setSelected}
          onFocus={(id) => {
            centerOn(id)
            // Only Center here saves the tree's opening person. A press on a
            // card is just browsing, so it doesn't change the tree for others.
            if (canEdit) void setRootPerson({ data: { treeId, personId: id } })
          }}
          onEdit={setEditing}
          onAddRelative={(type, personId) => setRelative({ type, personId })}
          onEditLink={setLinkTarget}
          onRemoveLink={async (link: LinkRef) => {
            await run(() =>
              link.kind === "parent"
                ? removeParentLink({ data: { treeId, linkId: link.id } })
                : removePartnership({ data: { treeId, partnershipId: link.id } }),
            )
          }}
          onReorderChildren={reorderChildren}
          onDelete={async (person) => {
            const done = await run(() => deletePerson({ data: { treeId, personId: person.id } }), t("person.deleted"))
            if (done.ok) setSelected(null)
          }}
        />

        <FormSheet
          open={creating || Boolean(editing)}
          onOpenChange={(open) => !open && (setCreating(false), setEditing(null))}
          title={editing ? t("person.editTitle") : family.people.length ? t("person.add") : t("person.addFirst")}
        >
          <PersonForm
            key={editing?.id ?? "new"}
            initial={editing ?? undefined}
            submitLabel={t("common.save")}
            onSubmit={async (values) => {
              if (editing) {
                const ok = await run(() => updatePerson({ data: { treeId, personId: editing.id, person: toFields(values) } }), t("person.saved"))
                if (ok.ok) setEditing(null)
              } else {
                const created = await run(() => createPerson({ data: { treeId, person: toFields(values) } }))
                if (created.ok) {
                  setCreating(false)
                  setSelected(created.value.id)
                }
              }
            }}
          />
        </FormSheet>

        <RelativeDialog
          family={family}
          target={relative}
          onClose={() => setRelative(null)}
          onCreate={async (values, link) => {
            if (!relative) return
            const relation = relationFor(relative, link)
            const created = await run(() => createPerson({ data: { treeId, person: toFields(values), relation } }))
            if (created.ok) {
              setRelative(null)
              setSelected(relative.personId)
            }
          }}
          onCreateUnknown={async (count, link) => {
            if (!relative) return
            const relation = relationFor(relative, link)
            const created = await run(() => addUnknownRelatives({ data: { treeId, relation, count } }))
            if (created.ok) {
              setRelative(null)
              setSelected(relative.personId)
            }
          }}
          onLink={async (otherId, link) => {
            if (!relative) return
            const { type, personId } = relative
            const done = await run(() =>
              type === "partner"
                ? addPartnership({
                    data: { treeId, personId, partnerId: otherId, endReason: link.status === "married" ? null : link.status },
                  })
                : addParentLink({
                    data: {
                      treeId,
                      parentId: type === "parent" ? otherId : personId,
                      childId: type === "parent" ? personId : otherId,
                      kind: link.kind,
                    },
                  }),
            )
            if (done.ok) setRelative(null)
          }}
        />

        <LinkForm
          target={linkTarget}
          onClose={() => setLinkTarget(null)}
          onSaveParent={async (linkId, kind) => {
            const done = await run(() => updateParentLink({ data: { treeId, linkId, kind } }), t("person.saved"))
            if (done.ok) setLinkTarget(null)
          }}
          onSavePartner={async (partnershipId, values) => {
            const done = await run(() => updatePartnership({ data: { treeId, partnershipId, ...values } }), t("person.saved"))
            if (done.ok) setLinkTarget(null)
          }}
        />
      </main>
    </>
  )
}
