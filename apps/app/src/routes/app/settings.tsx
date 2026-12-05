import { useState } from "react"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { CheckIcon, CopyIcon, KeyRoundIcon } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { createToken, getMcpSettings, revokeToken } from "@/functions/tokens"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useT } from "@/i18n/context"
import { errorKey } from "@/lib/error-message"

export const Route = createFileRoute("/app/settings")({
  loader: () => getMcpSettings(),
  component: SettingsPage,
})

function CopyField({ value, label }: { value: string; label: string }) {
  const { t } = useT()
  const [copied, setCopied] = useState(false)
  return (
    <InputGroup>
      <InputGroupInput readOnly value={value} aria-label={label} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          aria-label={t("common.copy")}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1500)
            } catch {
              toast.error(t("errors.generic"))
            }
          }}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}

function SettingsPage() {
  const { tokens, endpoint } = Route.useLoaderData()
  const { t, locale } = useT()
  const router = useRouter()
  const [name, setName] = useState("")
  const [pending, setPending] = useState(false)
  const [fresh, setFresh] = useState<string | null>(null)
  const date = (value: Date | string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value))

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-lg font-semibold">{t("settings.title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("mcp.title")}</CardTitle>
          <CardDescription>{t("mcp.body")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <Field>
            <FieldLabel>{t("mcp.endpoint")}</FieldLabel>
            <CopyField value={endpoint} label={t("mcp.endpoint")} />
          </Field>
          {fresh && (
            <Alert>
              <KeyRoundIcon />
              <AlertDescription className="flex flex-col gap-2">
                <span>{t("mcp.shownOnce")}</span>
                <CopyField value={fresh} label={t("mcp.token")} />
              </AlertDescription>
            </Alert>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={async (event) => {
              event.preventDefault()
              setPending(true)
              try {
                const { token } = await createToken({ data: { name } })
                setFresh(token)
                setName("")
                await router.invalidate()
              } catch (error) {
                toast.error(t(errorKey(error)))
              } finally {
                setPending(false)
              }
            }}
          >
            <Field className="flex-1">
              <FieldLabel htmlFor="token-name">{t("mcp.tokenName")}</FieldLabel>
              <Input id="token-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("mcp.tokenPlaceholder")} maxLength={60} required />
            </Field>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending && <Spinner data-icon="inline-start" />}
              {t("mcp.create")}
            </Button>
          </form>
          {tokens.length === 0 ? (
            <Empty className="rounded-lg border border-dashed py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <KeyRoundIcon />
                </EmptyMedia>
                <EmptyTitle>{t("mcp.empty")}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <ItemGroup className="gap-2">
              {tokens.map((token) => (
                <Item key={token.id} variant="outline" size="sm">
                  <ItemContent className="min-w-0">
                    <ItemTitle className="max-w-full truncate">{token.name}</ItemTitle>
                    <ItemDescription>
                      <span className="font-mono">{token.prefix}…</span> ·{" "}
                      {token.lastUsedAt ? t("mcp.lastUsed", { date: date(token.lastUsedAt) }) : t("mcp.neverUsed")}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <ConfirmDialog
                      trigger={
                        <Button variant="ghost" size="sm">
                          {t("mcp.revoke")}
                        </Button>
                      }
                      title={t("mcp.revoke")}
                      body={t("mcp.revokeConfirm", { name: token.name })}
                      action={t("mcp.revoke")}
                      onConfirm={async () => {
                        try {
                          await revokeToken({ data: { tokenId: token.id } })
                          await router.invalidate()
                        } catch (error) {
                          toast.error(t(errorKey(error)))
                        }
                      }}
                    />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
