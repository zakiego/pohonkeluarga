import { useEffect, useState } from "react"
import { BrandMark } from "@/components/brand-mark"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/i18n/context"
import type { MessageKey } from "@/i18n/format"
import { Desktop, events } from "./mygo"

// The desktop app's one screen of its own. Clicking sign in opens the web
// app's approval page in the browser (/device); once the person approves
// there, the Go side signs this window in and loads the web app.

const errorCodes = ["invalid_server", "outdated_server", "unreachable", "denied", "expired"] as const

function errorKey(error: unknown): MessageKey {
  const message = error instanceof Error ? error.message : String(error)
  const code = errorCodes.find((c) => message.includes(c))
  return code ? `desktop.errors.${code}` : "errors.generic"
}

function hostOf(server: string) {
  return server.replace(/^https?:\/\//, "")
}

type Waiting = { userCode: string; server: string }

export function SignIn({ offline }: { offline: boolean }) {
  const { t } = useT()
  const [server, setServer] = useState("")
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState(false)
  const [waiting, setWaiting] = useState<Waiting | null>(null)
  const [error, setError] = useState<MessageKey | null>(null)
  const [isOffline, setOffline] = useState(offline)

  useEffect(() => {
    void Desktop.state().then((s) => setServer(s.server))
    return events.signInEnded.on((reason) => {
      setWaiting(null)
      setError(errorKey(reason))
    })
  }, [])

  async function signIn() {
    setPending(true)
    setError(null)
    try {
      const start = await Desktop.signIn(server)
      setServer(start.server)
      setEditing(false)
      setWaiting({ userCode: start.userCode, server: start.server })
    } catch (e) {
      setError(errorKey(e))
    } finally {
      setPending(false)
    }
  }

  function cancel() {
    void Desktop.cancelSignIn()
    setWaiting(null)
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-2 self-center text-sm font-semibold">
          <BrandMark />
          {t("meta.app")}
        </div>
        <Card>
          {isOffline ? (
            <>
              <CardHeader>
                <CardTitle>{t("desktop.offlineTitle")}</CardTitle>
                <CardDescription>{t("desktop.offlineBody")}</CardDescription>
              </CardHeader>
              <CardFooter>
                <Button
                  className="w-full"
                  onClick={() => {
                    setOffline(false)
                    void Desktop.open()
                  }}
                >
                  {t("desktop.retry")}
                </Button>
              </CardFooter>
            </>
          ) : waiting ? (
            <>
              <CardHeader>
                <CardTitle>{t("desktop.waitingTitle")}</CardTitle>
                <CardDescription>{t("desktop.waitingBody")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="rounded-lg bg-muted py-3 text-center font-mono text-2xl font-semibold tracking-widest tabular-nums">
                  {waiting.userCode.length === 8 ? `${waiting.userCode.slice(0, 4)}-${waiting.userCode.slice(4)}` : waiting.userCode}
                </p>
                <p role="status" className="flex items-center justify-center gap-2 text-muted-foreground">
                  <Spinner />
                  {t("desktop.waiting")}
                </p>
              </CardContent>
              <CardFooter className="gap-2">
                <Button variant="outline" className="flex-1" onClick={cancel}>
                  {t("common.cancel")}
                </Button>
                <Button variant="secondary" className="flex-1" onClick={() => void Desktop.openApproval()}>
                  {t("desktop.reopen")}
                </Button>
              </CardFooter>
            </>
          ) : (
            <>
              <CardHeader>
                <CardTitle>{t("desktop.signInTitle")}</CardTitle>
                <CardDescription>{t("desktop.signInBody")}</CardDescription>
              </CardHeader>
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  void signIn()
                }}
              >
                <CardContent>
                  <FieldGroup>
                    {error && (
                      <Alert variant="destructive">
                        <AlertDescription>{t(error)}</AlertDescription>
                      </Alert>
                    )}
                    {editing && (
                      <Field>
                        <FieldLabel htmlFor="server">{t("desktop.server")}</FieldLabel>
                        <Input
                          id="server"
                          value={server}
                          onChange={(e) => setServer(e.currentTarget.value)}
                          inputMode="url"
                          autoCapitalize="off"
                          autoCorrect="off"
                          spellCheck={false}
                          autoFocus
                          required
                        />
                      </Field>
                    )}
                    <Button type="submit" disabled={pending || !server} className="w-full">
                      {pending && <Spinner data-icon="inline-start" />}
                      {t("desktop.signIn")}
                    </Button>
                  </FieldGroup>
                </CardContent>
              </form>
              {!editing && (
                <CardFooter className="justify-center gap-1 text-sm text-muted-foreground">
                  <span className="truncate">{hostOf(server)}</span>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {t("desktop.changeServer")}
                  </button>
                </CardFooter>
              )}
            </>
          )}
        </Card>
      </div>
    </main>
  )
}
