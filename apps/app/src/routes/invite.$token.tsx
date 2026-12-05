import { useState } from "react"
import { Link, createFileRoute, redirect, useRouter } from "@tanstack/react-router"
import { BrandMark } from "@/components/brand-mark"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { acceptInvite, getInvite } from "@/functions/sharing"
import { authClient } from "@/lib/auth-client"
import { getViewer } from "@/functions/trees"
import { useT } from "@/i18n/context"
import { errorKey } from "@/lib/error-message"

export const Route = createFileRoute("/invite/$token")({
  beforeLoad: async ({ location }) => {
    if (!(await getViewer())) throw redirect({ to: "/signup", search: { next: location.href } })
  },
  loader: ({ params }) => getInvite({ data: { token: params.token } }),
  component: InvitePage,
})

function InvitePage() {
  const invite = Route.useLoaderData()
  const { token } = Route.useParams()
  const { t } = useT()
  const router = useRouter()
  const [pending, setPending] = useState(false)

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link to="/app" className="flex items-center gap-2 self-center text-sm font-semibold">
          <BrandMark />
          {t("meta.app")}
        </Link>
        <Card>
          {invite.status === "gone" ? (
            <>
              <CardHeader>
                <CardTitle>{t("sharing.gone")}</CardTitle>
              </CardHeader>
              <CardFooter>
                <Button variant="outline" className="w-full" render={<Link to="/app" />}>
                  {t("sharing.toTrees")}
                </Button>
              </CardFooter>
            </>
          ) : (
            <>
              <CardHeader>
                <CardTitle className="text-balance">
                  {t("sharing.acceptTitle", { inviter: invite.inviterName, tree: invite.treeName })}
                </CardTitle>
                <CardDescription>{t(`roles.${invite.role}`)}</CardDescription>
              </CardHeader>
              {invite.status === "wrong_email" && (
                <CardContent className="text-sm text-muted-foreground">{t("sharing.wrongEmail", { email: invite.email })}</CardContent>
              )}
              <CardFooter>
                {invite.status === "open" && (
                  <Button
                    className="w-full"
                    disabled={pending}
                    onClick={async () => {
                      setPending(true)
                      try {
                        const { treeId } = await acceptInvite({ data: { token } })
                        toast.success(t("sharing.joined"))
                        await router.navigate({ to: "/app/t/$treeId", params: { treeId } })
                      } catch (error) {
                        toast.error(t(errorKey(error)))
                        setPending(false)
                      }
                    }}
                  >
                    {pending && <Spinner data-icon="inline-start" />}
                    {t("sharing.accept")}
                  </Button>
                )}
                {invite.status === "wrong_email" && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={async () => {
                      try {
                        await authClient.signOut()
                        await router.navigate({ to: "/login", search: { next: `/invite/${token}` } })
                      } catch (error) {
                        toast.error(t(errorKey(error)))
                      }
                    }}
                  >
                    {t("sharing.useOtherAccount")}
                  </Button>
                )}
                {invite.status === "member" && (
                  <Button className="w-full" render={<Link to="/app/t/$treeId" params={{ treeId: invite.treeId }} />}>
                    {t("sharing.alreadyMember")}
                  </Button>
                )}
              </CardFooter>
            </>
          )}
        </Card>
      </div>
    </main>
  )
}
