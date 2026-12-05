import { useState } from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { BrandMark } from "@/components/brand-mark"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/i18n/context"
import type { MessageKey } from "@/i18n/format"
import { authClient } from "@/lib/auth-client"

function authErrorKey(code: string | undefined, message: string | undefined): MessageKey {
  if (message === "signup_invite_only") return "errors.signup_invite_only"
  if (code === "INVALID_EMAIL_OR_PASSWORD") return "errors.invalid_credentials"
  if (code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") return "errors.email_taken"
  if (code === "PASSWORD_TOO_SHORT") return "auth.passwordHint"
  return "errors.generic"
}

// Where to go after signing in. Only same-site paths, so a crafted link
// can't bounce someone to another site.
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/app"
}

export function AuthForm({ mode, next }: { mode: "signin" | "signup"; next: string }) {
  const { t } = useT()
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<MessageKey | null>(null)

  async function submit(form: FormData) {
    setPending(true)
    setError(null)
    const email = String(form.get("email") ?? "").trim()
    const password = String(form.get("password") ?? "")
    const result =
      mode === "signup"
        ? await authClient.signUp.email({ name: String(form.get("name") ?? "").trim(), email, password })
        : await authClient.signIn.email({ email, password })
    if (result.error) {
      setError(authErrorKey(result.error.code, result.error.message))
      setPending(false)
      return
    }
    await router.invalidate()
    await router.navigate({ to: next })
  }

  const other = mode === "signup" ? "/login" : "/signup"
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link to="/" className="flex items-center gap-2 self-center text-sm font-semibold">
          <BrandMark />
          {t("meta.app")}
        </Link>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold">{t(mode === "signup" ? "auth.signUpTitle" : "auth.signInTitle")}</CardTitle>
          </CardHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void submit(new FormData(event.currentTarget))
            }}
          >
            <CardContent>
              <FieldGroup>
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{t(error)}</AlertDescription>
                  </Alert>
                )}
                {mode === "signup" && (
                  <Field>
                    <FieldLabel htmlFor="name">{t("auth.name")}</FieldLabel>
                    <Input id="name" name="name" autoComplete="name" required />
                  </Field>
                )}
                <Field>
                  <FieldLabel htmlFor="email">{t("auth.email")}</FieldLabel>
                  <Input id="email" name="email" type="email" autoComplete="email" required />
                </Field>
                <Field>
                  <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    minLength={8}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    required
                  />
                  {mode === "signup" && <FieldDescription>{t("auth.passwordHint")}</FieldDescription>}
                </Field>
                <Button type="submit" disabled={pending} className="w-full">
                  {pending && <Spinner data-icon="inline-start" />}
                  {t(mode === "signup" ? "auth.signUp" : "auth.signIn")}
                </Button>
              </FieldGroup>
            </CardContent>
          </form>
          <CardFooter className="justify-center gap-1 text-sm text-muted-foreground">
            {t(mode === "signup" ? "auth.haveAccount" : "auth.noAccount")}
            <Link to={other} search={{ next }} className="font-medium text-foreground underline-offset-4 hover:underline">
              {t(mode === "signup" ? "auth.signIn" : "auth.signUp")}
            </Link>
          </CardFooter>
        </Card>
      </div>
    </main>
  )
}
