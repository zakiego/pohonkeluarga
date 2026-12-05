import { useEffect, useState } from "react"
import { Link, createFileRoute, redirect } from "@tanstack/react-router"
import { BrandMark } from "@/components/brand-mark"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { getViewer } from "@/functions/trees"
import { useT } from "@/i18n/context"
import { authClient } from "@/lib/auth-client"

// The desktop app opens this page to sign in: the person checks the code
// matches the one the app shows, then approves. See server/desktop-auth.ts.
export const Route = createFileRoute("/device")({
  validateSearch: (search: Record<string, unknown>) => ({
    user_code: typeof search.user_code === "string" ? search.user_code : "",
  }),
  beforeLoad: async ({ location }) => {
    const viewer = await getViewer()
    if (!viewer) throw redirect({ to: "/login", search: { next: location.href } })
    return { viewer }
  },
  component: DevicePage,
})

type State = "checking" | "pending" | "approving" | "approved" | "denied" | "invalid"

// Codes are 8 characters. Shown as ABCD-EFGH so they're easy to compare.
function formatUserCode(code: string): string {
  const clean = code.replace(/[^a-z0-9]/gi, "").toUpperCase()
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean
}

function DevicePage() {
  const { user_code } = Route.useSearch()
  const { viewer } = Route.useRouteContext()
  const { t } = useT()
  const code = user_code.replace(/-/g, "").toUpperCase()
  const [state, setState] = useState<State>(code ? "checking" : "invalid")

  useEffect(() => {
    if (!code) return
    let live = true
    // Checking the code also ties it to the signed-in account, which approve needs.
    void authClient.device({ query: { user_code: code } }).then(({ data, error }) => {
      if (!live) return
      if (error || !data) setState("invalid")
      else if (data.status === "approved") setState("approved")
      else if (data.status === "denied") setState("denied")
      else if (data.status === "pending") setState("pending")
      else setState("invalid")
    })
    return () => {
      live = false
    }
  }, [code])

  async function decide(approve: boolean) {
    setState("approving")
    const { error } = approve
      ? await authClient.device.approve({ userCode: code })
      : await authClient.device.deny({ userCode: code })
    setState(error ? "invalid" : approve ? "approved" : "denied")
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link to="/app" className="flex items-center gap-2 self-center text-sm font-semibold">
          <BrandMark />
          {t("meta.app")}
        </Link>
        <Card>
          {state === "approved" || state === "denied" || state === "invalid" ? (
            <CardHeader>
              <CardTitle>{t(`device.${state}Title`)}</CardTitle>
              <CardDescription>{t(`device.${state}Body`)}</CardDescription>
            </CardHeader>
          ) : (
            <>
              <CardHeader>
                <CardTitle>{t("device.title")}</CardTitle>
                <CardDescription>{t("device.body", { email: viewer.email })}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="rounded-lg bg-muted py-3 text-center font-mono text-2xl font-semibold tracking-widest tabular-nums" aria-label={t("device.code")}>
                  {formatUserCode(code)}
                </p>
              </CardContent>
              <CardFooter className="gap-2">
                <Button variant="outline" className="flex-1" disabled={state !== "pending"} onClick={() => void decide(false)}>
                  {t("device.deny")}
                </Button>
                <Button className="flex-1" disabled={state !== "pending"} onClick={() => void decide(true)}>
                  {state !== "pending" && <Spinner data-icon="inline-start" />}
                  {t("device.approve")}
                </Button>
              </CardFooter>
            </>
          )}
        </Card>
      </div>
    </main>
  )
}
