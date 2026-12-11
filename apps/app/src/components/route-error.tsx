import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router"
import { CloudOffIcon, MapPinOffIcon, RotateCwIcon, TriangleAlertIcon } from "lucide-react"
import { BrandMark } from "@/components/brand-mark"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/i18n/context"
import { errorKey } from "@/lib/error-message"
import { cn } from "@/lib/utils"

// True inside the signed-in layout, which already draws the top bar. Outside
// it (a sign-in page, or when the layout itself failed) the page draws the
// mark on its own so it still looks like the app.
export const AppShellContext = createContext(false)

function StatePage({ icon, title, body, children }: { icon: ReactNode; title: string; body: string; children: ReactNode }) {
  const inShell = useContext(AppShellContext)
  return (
    <main className={cn("flex flex-1 flex-col items-center justify-center px-4 py-16", !inShell && "min-h-dvh bg-background")}>
      {!inShell && <BrandMark className="size-8" />}
      <Empty className="max-w-md flex-none">
        <EmptyHeader>
          {inShell && <EmptyMedia variant="icon">{icon}</EmptyMedia>}
          <EmptyTitle className="text-lg font-semibold">{title}</EmptyTitle>
          <EmptyDescription>{body}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row flex-wrap justify-center gap-2">{children}</EmptyContent>
      </Empty>
    </main>
  )
}

// The landing page and the docs are static files outside the app's router,
// so these are plain links that load a new page.
function HomeLink() {
  const { t } = useT()
  return (
    <Button variant="outline" render={<a href="/" />}>
      {t("page.home")}
    </Button>
  )
}

export function NotFound() {
  const { t } = useT()
  return (
    <StatePage icon={<MapPinOffIcon />} title={t("page.notFoundTitle")} body={t("page.notFoundBody")}>
      <Button render={<Link to="/app" />}>{t("page.trees")}</Button>
      <HomeLink />
    </StatePage>
  )
}

// The router's error page. A tree the person can't see reads as not found;
// a server that's down says so and points at the parts that still work.
export function RouteError({ error }: ErrorComponentProps) {
  const { t } = useT()
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)
  const key = errorKey(error)

  useEffect(() => {
    console.error(error)
  }, [error])

  if (key === "errors.not_found") return <NotFound />

  const unavailable = key === "errors.unavailable"
  async function retry() {
    setRetrying(true)
    try {
      await router.invalidate()
    } finally {
      setRetrying(false)
    }
  }

  return (
    <StatePage
      icon={unavailable ? <CloudOffIcon /> : <TriangleAlertIcon />}
      title={t(unavailable ? "page.unavailableTitle" : "page.errorTitle")}
      body={t(unavailable ? "page.unavailableBody" : key === "errors.generic" ? "page.errorBody" : key)}
    >
      <Button onClick={retry} disabled={retrying}>
        {retrying ? <Spinner data-icon="inline-start" /> : <RotateCwIcon data-icon="inline-start" />}
        {t("page.retry")}
      </Button>
      <HomeLink />
      {unavailable && (
        <Button variant="ghost" render={<a href="/docs" />}>
          {t("page.docs")}
        </Button>
      )}
    </StatePage>
  )
}
