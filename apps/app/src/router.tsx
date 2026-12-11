import { createRouter as createTanStackRouter } from "@tanstack/react-router"
import { NotFound, RouteError } from "./components/route-error"
import { routeTree } from "./routeTree.gen"

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,

    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    // Every route gets the app's own pages instead of the router's plain ones.
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFound,
  })

  return router
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
