import { useEffect } from "react"
import { Outlet, createFileRoute, redirect, useMatch } from "@tanstack/react-router"
import { AppHeader } from "@/components/app-header"
import { AppShellContext } from "@/components/route-error"
import { getViewer } from "@/functions/trees"
import { loadOrKeep, remember } from "@/lib/last-good"

export const Route = createFileRoute("/app")({
  beforeLoad: async ({ location }) => {
    // During an outage a page already open keeps its signed-in layout.
    const { value: viewer } = await loadOrKeep("viewer", () => getViewer())
    if (!viewer) throw redirect({ to: "/login", search: { next: location.href } })
    return { viewer }
  },
  component: AppLayout,
})

function AppLayout() {
  const { viewer } = Route.useRouteContext()
  useEffect(() => remember("viewer", viewer), [viewer])
  // The tree page draws its own bar with the tree's name and actions in it.
  // When the tree fails to load, its error page needs this one.
  const onTree = useMatch({ from: "/app/t/$treeId/", shouldThrow: false, select: (match) => match.status !== "error" })
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {!onTree && <AppHeader />}
      <AppShellContext value={true}>
        <Outlet />
      </AppShellContext>
    </div>
  )
}
