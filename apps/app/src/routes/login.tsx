import { createFileRoute, redirect } from "@tanstack/react-router"
import { AuthForm, safeNext } from "@/components/auth-form"
import { getViewer } from "@/functions/trees"

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({ next: safeNext(search.next) }),
  beforeLoad: async ({ search }) => {
    if (await getViewer()) throw redirect({ to: search.next })
  },
  component: Page,
})

function Page() {
  const { next } = Route.useSearch()
  return <AuthForm mode="signin" next={next} />
}
