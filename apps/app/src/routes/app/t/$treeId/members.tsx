import { useState } from "react"
import { Link, createFileRoute, useRouter } from "@tanstack/react-router"
import { ArrowLeftIcon, CheckIcon, CopyIcon, LinkIcon, UserPlusIcon } from "lucide-react"
import { ConfirmDialog as Confirm } from "@/components/confirm-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  createInvite,
  createShareLink,
  listMembers,
  listShareLinks,
  removeMember,
  revokeInvite,
  revokeShareLink,
  updateMemberRole,
} from "@/functions/sharing"
import { deleteTree, renameTree } from "@/functions/trees"
import { getTreeData } from "@/functions/people"
import { DevDataToggle, useDevFixture } from "@/components/dev-data-toggle"
import { useT } from "@/i18n/context"
import { errorKey } from "@/lib/error-message"
import { initials } from "@/lib/person"

export const Route = createFileRoute("/app/t/$treeId/members")({
  loader: async ({ params }) => {
    const [members, tree] = await Promise.all([
      listMembers({ data: { treeId: params.treeId } }),
      getTreeData({ data: { treeId: params.treeId } }),
    ])
    // Only owners manage share links.
    const shareLinks = members.role === "owner" ? await listShareLinks({ data: { treeId: params.treeId } }) : []
    return { ...members, shareLinks, treeName: tree.tree.name }
  },
  component: MembersPage,
})

type Role = "viewer" | "editor" | "owner"
const roleItems = (t: ReturnType<typeof useT>["t"]) =>
  (["viewer", "editor", "owner"] as const).map((value) => ({ value, label: t(`roles.${value}`) }))

function RoleSelect({ value, onChange, disabled }: { value: Role; onChange: (role: Role) => void; disabled?: boolean }) {
  const { t } = useT()
  const items = roleItems(t)
  return (
    <Select items={items} value={value} onValueChange={(next: string | null) => next && onChange(next as Role)} disabled={disabled}>
      <SelectTrigger size="sm" aria-label={t("sharing.role")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function CopyLink({ url }: { url: string }) {
  const { t } = useT()
  const [copied, setCopied] = useState(false)
  return (
    <InputGroup>
      <InputGroupInput readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          aria-label={t("common.copy")}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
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

function InviteDialog({ treeId }: { treeId: string }) {
  const { t } = useT()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<Role>("viewer")
  const [pending, setPending] = useState(false)
  const [link, setLink] = useState<{ url: string; email: string } | null>(null)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setLink(null)
      }}
    >
      <DialogTrigger
        render={
          <Button size="sm">
            <UserPlusIcon data-icon="inline-start" />
            {t("sharing.invite")}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("sharing.inviteTitle")}</DialogTitle>
        </DialogHeader>
        {link ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{t("sharing.linkReady", { email: link.email })}</p>
            <CopyLink url={link.url} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common.done")}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              const email = String(new FormData(event.currentTarget).get("email") ?? "").trim()
              setPending(true)
              try {
                const { token } = await createInvite({ data: { treeId, email, role } })
                setLink({ url: `${location.origin}/invite/${token}`, email })
                await router.invalidate()
              } catch (error) {
                toast.error(t(errorKey(error)))
              } finally {
                setPending(false)
              }
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="invite-email">{t("sharing.inviteEmail")}</FieldLabel>
                <Input id="invite-email" name="email" type="email" required autoFocus />
              </Field>
              <Field>
                <FieldLabel>{t("sharing.role")}</FieldLabel>
                <RoleSelect value={role} onChange={setRole} />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending && <Spinner data-icon="inline-start" />}
                {t("sharing.invite")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

const durations = ["1", "7", "30", "never"] as const
type Duration = (typeof durations)[number]

function ShareLinkDialog({ treeId }: { treeId: string }) {
  const { t } = useT()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [duration, setDuration] = useState<Duration>("7")
  const [pending, setPending] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const items = durations.map((value) => ({ value, label: t(`shareLinks.duration.${value}`) }))
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setUrl(null)
      }}
    >
      <DialogTrigger
        render={
          <Button size="sm" variant="outline">
            <LinkIcon data-icon="inline-start" />
            {t("shareLinks.create")}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("shareLinks.createTitle")}</DialogTitle>
        </DialogHeader>
        {url ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{t("shareLinks.ready")}</p>
            <CopyLink url={url} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common.done")}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              setPending(true)
              try {
                const { token } = await createShareLink({ data: { treeId, duration } })
                setUrl(`${location.origin}/share/${token}`)
                await router.invalidate()
              } catch (error) {
                toast.error(t(errorKey(error)))
              } finally {
                setPending(false)
              }
            }}
          >
            <p className="text-sm text-muted-foreground">{t("shareLinks.createBody")}</p>
            <Field>
              <FieldLabel>{t("shareLinks.expires")}</FieldLabel>
              <Select items={items} value={duration} onValueChange={(next: string | null) => next && setDuration(next as Duration)}>
                <SelectTrigger aria-label={t("shareLinks.expires")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending && <Spinner data-icon="inline-start" />}
                {t("shareLinks.create")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function MembersPage() {
  const loaded = Route.useLoaderData()
  const data = useDevFixture(loaded, (fixtures, mode) =>
    mode === "worst"
      ? ({ ...loaded, ...fixtures.worstMembers, role: "owner", me: "me", treeName: fixtures.worstTreeName } as typeof loaded)
      : null,
  )
  const { treeId } = Route.useParams()
  const { t, locale } = useT()
  const router = useRouter()
  const isOwner = data.role === "owner"
  const date = (value: Date | string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value))
  const now = Date.now()
  const [name, setName] = useState(data.treeName)

  async function run(action: () => Promise<unknown>, success?: string) {
    try {
      await action()
      await router.invalidate()
      if (success) toast.success(success)
      return true
    } catch (error) {
      toast.error(t(errorKey(error)))
      return false
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <DevDataToggle modes={["worst"]} />
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label={t("common.back")} render={<Link to="/app/t/$treeId" params={{ treeId }} />}>
          <ArrowLeftIcon />
        </Button>
        <h1 className="min-w-0 truncate text-lg font-semibold">{t("sharing.title")}</h1>
        <div className="ml-auto">{isOwner && <InviteDialog treeId={treeId} />}</div>
      </div>

      <ItemGroup className="gap-2">
        {data.members.map((member) => (
          <Item key={member.userId} variant="outline" className="bg-card">
            <ItemMedia>
              <Avatar className="size-8">
                <AvatarFallback className="text-xs font-semibold">{initials(member.name)}</AvatarFallback>
              </Avatar>
            </ItemMedia>
            <ItemContent className="min-w-0 basis-40">
              <ItemTitle className="max-w-full">
                <span className="truncate">{member.name}</span>
                {member.userId === data.me && <span className="shrink-0 font-normal text-muted-foreground">({t("sharing.you")})</span>}
              </ItemTitle>
              <ItemDescription className="truncate">{member.email}</ItemDescription>
            </ItemContent>
            <ItemActions className="ml-auto">
              {isOwner ? (
                <RoleSelect
                  value={member.role}
                  onChange={(role) => void run(() => updateMemberRole({ data: { treeId, userId: member.userId, role } }))}
                />
              ) : (
                <span className="text-sm text-muted-foreground">{t(`roles.${member.role}`)}</span>
              )}
              {isOwner && member.userId !== data.me && (
                <Confirm
                  trigger={
                    <Button variant="ghost" size="sm">
                      {t("sharing.remove")}
                    </Button>
                  }
                  title={t("sharing.remove")}
                  body={t("sharing.removeConfirm", { name: member.name })}
                  action={t("sharing.remove")}
                  onConfirm={async () => {
                    await run(() => removeMember({ data: { treeId, userId: member.userId } }))
                  }}
                />
              )}
            </ItemActions>
          </Item>
        ))}
        {data.invites.map((invite) => (
          <Item key={invite.id} variant="outline" className="border-dashed">
            <ItemContent className="min-w-0 basis-40">
              <ItemTitle className="max-w-full truncate">{invite.email}</ItemTitle>
              <ItemDescription>
                {t("sharing.pending")} · {t(`roles.${invite.role}`)}
              </ItemDescription>
            </ItemContent>
            <ItemActions className="ml-auto">
              <Button variant="ghost" size="sm" onClick={() => void run(() => revokeInvite({ data: { treeId, inviteId: invite.id } }))}>
                {t("sharing.revoke")}
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>

      {isOwner && (
        <Card>
          <CardHeader>
            <CardTitle>{t("shareLinks.title")}</CardTitle>
            <CardDescription>{t("shareLinks.body")}</CardDescription>
            <CardAction>
              <ShareLinkDialog treeId={treeId} />
            </CardAction>
          </CardHeader>
          {data.shareLinks.length > 0 && (
            <CardContent>
              <ItemGroup className="gap-2">
                {data.shareLinks.map((link) => {
                  const expired = link.expiresAt !== null && new Date(link.expiresAt).getTime() <= now
                  return (
                    <Item key={link.id} variant="outline" size="sm">
                      <ItemMedia variant="icon">
                        <LinkIcon />
                      </ItemMedia>
                      <ItemContent className="min-w-0 basis-40">
                        <ItemTitle>{t("shareLinks.item", { date: date(link.createdAt) })}</ItemTitle>
                        <ItemDescription>
                          {t(`roles.${link.role}`)} ·{" "}
                          {link.expiresAt === null
                            ? t("shareLinks.never")
                            : expired
                              ? t("shareLinks.expired")
                              : t("shareLinks.expiresOn", { date: date(link.expiresAt) })}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions className="ml-auto">
                        <Confirm
                          trigger={
                            <Button variant="ghost" size="sm">
                              {expired ? t("common.delete") : t("sharing.revoke")}
                            </Button>
                          }
                          title={expired ? t("common.delete") : t("sharing.revoke")}
                          body={t("shareLinks.revokeConfirm")}
                          action={expired ? t("common.delete") : t("sharing.revoke")}
                          onConfirm={async () => {
                            await run(() => revokeShareLink({ data: { treeId, linkId: link.id } }))
                          }}
                        />
                      </ItemActions>
                    </Item>
                  )
                })}
              </ItemGroup>
            </CardContent>
          )}
        </Card>
      )}

      {isOwner && (
        <Card>
          <CardHeader>
            <CardTitle>{t("sharing.settingsTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <form
              className="flex items-end gap-2"
              onSubmit={async (event) => {
                event.preventDefault()
                await run(() => renameTree({ data: { treeId, name } }), t("person.saved"))
              }}
            >
              <Field className="flex-1">
                <FieldLabel htmlFor="tree-name">{t("trees.name")}</FieldLabel>
                <Input id="tree-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
              </Field>
              <Button type="submit" variant="outline" disabled={!name.trim() || name === data.treeName}>
                {t("common.save")}
              </Button>
            </form>
            <Field>
              <Confirm
                trigger={
                  <Button variant="destructive" className="self-start">
                    {t("trees.deleteTree")}
                  </Button>
                }
                title={t("trees.deleteTree")}
                body={t("trees.deleteConfirm", { name: data.treeName })}
                action={t("common.delete")}
                onConfirm={async () => {
                  // Straight to the list: reloading this page first would ask
                  // for a tree that's gone.
                  try {
                    await deleteTree({ data: { treeId } })
                    await router.navigate({ to: "/app" })
                  } catch (error) {
                    toast.error(t(errorKey(error)))
                  }
                }}
              />
            </Field>
          </CardContent>
        </Card>
      )}

      {!isOwner && (
        <Confirm
          trigger={
            <Button variant="outline" className="self-start">
              {t("sharing.leave")}
            </Button>
          }
          title={t("sharing.leave")}
          body={t("sharing.leaveConfirm", { tree: data.treeName })}
          action={t("sharing.leave")}
          onConfirm={async () => {
            try {
              await removeMember({ data: { treeId, userId: data.me } })
              await router.navigate({ to: "/app" })
            } catch (error) {
              toast.error(t(errorKey(error)))
            }
          }}
        />
      )}
    </main>
  )
}
