import { useEffect, useMemo, useRef, useState } from "react"
import { Link, createFileRoute, useRouter } from "@tanstack/react-router"
import { CloudOffIcon, PencilIcon, PlusIcon, RotateCwIcon, UsersIcon } from "lucide-react"
import { AppHeader } from "@/components/app-header"
import { FormSheet } from "@/components/form-sheet"
import { usePersonName } from "@/components/person-name"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { toast } from "@/components/ui/toast"
import { buildFamily } from "@/components/tree/family"
import { PersonForm, type PersonFormValues } from "@/components/tree/person-form"
import { PersonSheet, type LinkRef } from "@/components/tree/person-sheet"
import { LinkForm, type LinkTarget } from "@/components/tree/link-form"
import { PersonSearch } from "@/components/tree/person-search"
import { ConnectionBar, ConnectionPicker } from "@/components/tree/connection-bar"
import { RelativeDialog, type RelativeLink, type RelativeType } from "@/components/tree/relative-dialog"
import { TreeCanvas } from "@/components/tree/tree-canvas"
import { ViewSettings } from "@/components/tree/view-settings"
import { compact, useTreeExplorer, validateTreeSearch, type TreeSearch } from "@/components/tree/use-tree-explorer"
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
import { errorKey } from "@/lib/error-message"
import { loadOrKeep, remember } from "@/lib/last-good"
import type { PersonView } from "@/lib/person"

export const Route = createFileRoute("/app/t/$treeId/")({
  validateSearch: validateTreeSearch,
  // A reload that can't reach the server keeps the tree on screen, marked stale.
  loader: async ({ params }) => {
    const { value, stale } = await loadOrKeep(`tree:${params.treeId}`, () => getTreeData({ data: { treeId: params.treeId } }))
    return { ...value, stale }
  },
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
  useEffect(() => {
    if (!loaded.stale) remember(`tree:${treeId}`, loaded)
  }, [treeId, loaded])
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
  const explorer = useTreeExplorer(family, data.tree.rootPersonId, search, setSearch)
  const { focusId, rootId, sides, branch, branchItems, pickBranch, view, setView, viewLoaded, selected, setSelected, camera, centerOn } =
    explorer
  const { withId, connection, connectionKin, connect, closeConnection, picker, setPickerOpen, startConnection } = explorer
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
                disabled={creating || Boolean(editing) || Boolean(relative) || Boolean(linkTarget) || picker.open}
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
        {loaded.stale && <StaleNotice />}
        <div className="relative min-h-[calc(100dvh-3.5rem)] flex-1">
          {focusId ? (
            <TreeCanvas
              family={family}
              focusId={focusId}
              rootId={rootId!}
              sides={sides}
              connection={connection}
              display={view}
              selectedId={selected}
              camera={camera}
              onCameraChange={setSearch}
              // The saved view can change the generations drawn, which moves
              // the cards, so the canvas waits for it before its first spot.
              ready={viewLoaded}
              // A press on someone else moves the point of view to them. A
              // second press on the person in the middle opens their details.
              // On a connection every press opens details, so the line stays put.
              onPress={(id) => (id === focusId || connection ? setSelected(id) : centerOn(id))}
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
              {connection && withId ? (
                <ConnectionBar
                  from={family.byId.get(focusId)!}
                  to={family.byId.get(withId)!}
                  kin={connectionKin}
                  onSwap={() => connect(withId, focusId)}
                  onClose={closeConnection}
                />
              ) : (
                <ViewSettings
                  view={view}
                  onChange={setView}
                  branches={branchItems}
                  branch={branch!}
                  onBranchChange={pickBranch}
                />
              )}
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
          connectedId={withId}
          canEdit={canEdit}
          onClose={() => setSelected(null)}
          onOpen={setSelected}
          onFocus={(id) => {
            centerOn(id)
            // Only Center here saves the tree's opening person. A press on a
            // card is just browsing, so it doesn't change the tree for others.
            if (canEdit) void setRootPerson({ data: { treeId, personId: id } })
          }}
          onConnect={startConnection}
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

        {focusId && (
          <ConnectionPicker
            family={family}
            focusId={focusId}
            picker={picker}
            onOpenChange={setPickerOpen}
            onPick={(id) => connect(focusId, id)}
          />
        )}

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

// Shown over the canvas while the tree on screen is the last one that loaded.
function StaleNotice() {
  const { t } = useT()
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)
  return (
    <Alert className="absolute inset-x-4 top-14 z-20 sm:top-3 mx-auto w-auto max-w-md shadow-sm">
      <CloudOffIcon />
      <AlertTitle>{t("page.staleTitle")}</AlertTitle>
      <AlertDescription>{t("page.staleBody")}</AlertDescription>
      <div className="col-start-2 mt-2">
        <Button
          size="sm"
          variant="outline"
          disabled={retrying}
          onClick={async () => {
            setRetrying(true)
            await router.invalidate().finally(() => setRetrying(false))
          }}
        >
          <RotateCwIcon data-icon="inline-start" />
          {t("page.retry")}
        </Button>
      </div>
    </Alert>
  )
}
