import { useMemo } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import { AppHeader } from "@/components/app-header"
import { BrandMark } from "@/components/brand-mark"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { buildFamily } from "@/components/tree/family"
import { ConnectionBar, ConnectionPicker } from "@/components/tree/connection-bar"
import { PersonSearch } from "@/components/tree/person-search"
import { PersonSheet } from "@/components/tree/person-sheet"
import { TreeCanvas } from "@/components/tree/tree-canvas"
import { compact, useTreeExplorer, validateTreeSearch, type TreeSearch } from "@/components/tree/use-tree-explorer"
import { ViewSettings } from "@/components/tree/view-settings"
import { getSharedTree } from "@/functions/sharing"
import { useT } from "@/i18n/context"
import type { PersonView } from "@/lib/person"

// A tree opened from a share link: read-only, and no account needed. The
// token in the URL is the access, so the page keeps it out of the Referer.
export const Route = createFileRoute("/share/$token")({
  validateSearch: validateTreeSearch,
  loader: ({ params }) => getSharedTree({ data: { token: params.token } }),
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.tree.name} · Pohon Keluarga` : "Pohon Keluarga" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedTreePage,
})

function SharedTreePage() {
  const data = Route.useLoaderData()
  return data ? <SharedTree data={data} /> : <LinkGone />
}

function LinkGone() {
  const { t } = useT()
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link to="/" className="flex items-center gap-2 self-center text-sm font-semibold">
          <BrandMark />
          {t("meta.app")}
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>{t("shareLinks.goneTitle")}</CardTitle>
            <CardDescription>{t("shareLinks.goneBody")}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" className="w-full" render={<Link to="/app" />}>
              {t("sharing.toTrees")}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </main>
  )
}

type SharedData = NonNullable<ReturnType<typeof Route.useLoaderData>>

const noop = () => {}
const asyncNoop = async () => {}

function SharedTree({ data }: { data: SharedData }) {
  const { t } = useT()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const family = useMemo(
    () => buildFamily(data.people as PersonView[], data.links, data.partnerships),
    [data.people, data.links, data.partnerships],
  )
  const setSearch = (patch: Partial<TreeSearch>) =>
    void navigate({ search: (prev) => compact({ ...prev, ...patch }), replace: true, resetScroll: false })
  const explorer = useTreeExplorer(family, data.tree.rootPersonId, search, setSearch)
  const { focusId, rootId, sides, branch, branchItems, pickBranch, view, setView, viewLoaded, selected, setSelected, camera, centerOn } =
    explorer
  const { withId, connection, connectionKin, connect, closeConnection, picker, setPickerOpen, startConnection } = explorer

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <AppHeader
        account={false}
        title={
          <>
            <h1 className="min-w-0 truncate text-sm font-semibold">{data.tree.name}</h1>
            <Badge variant="secondary" className="shrink-0">
              {t("shareLinks.readOnly")}
            </Badge>
          </>
        }
        actions={focusId && <PersonSearch family={family} disabled={picker.open} onPick={centerOn} />}
      />
      <main className="relative flex min-h-0 flex-1 flex-col">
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
              ready={viewLoaded}
              // On a connection every press opens details, so the line stays put.
              onPress={(id) => (id === focusId || connection ? setSelected(id) : centerOn(id))}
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
                <ViewSettings view={view} onChange={setView} branches={branchItems} branch={branch!} onBranchChange={pickBranch} />
              )}
            </TreeCanvas>
          ) : (
            <Empty className="absolute inset-0">
              <EmptyHeader>
                <EmptyTitle>{t("tree.emptyViewer")}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </div>

        <PersonSheet
          family={family}
          personId={selected}
          focusId={focusId}
          connectedId={withId}
          canEdit={false}
          onClose={() => setSelected(null)}
          onOpen={setSelected}
          onFocus={centerOn}
          onConnect={startConnection}
          onEdit={noop}
          onAddRelative={noop}
          onEditLink={noop}
          onRemoveLink={asyncNoop}
          onDelete={asyncNoop}
          onReorderChildren={asyncNoop}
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
      </main>
    </div>
  )
}
