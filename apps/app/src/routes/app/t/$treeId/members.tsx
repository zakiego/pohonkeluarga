import { useState } from "react"
import { Link, createFileRoute, useRouter } from "@tanstack/react-router"
import { ArrowLeftIcon, CheckIcon, CopyIcon, UserPlusIcon } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { createInvite, listMembers, removeMember, revokeInvite, updateMemberRole } from "@/functions/sharing"
import { deleteTree, renameTree } from "@/functions/trees"
import { getTreeData } from "@/functions/people"
import { useT } from "@/i18n/context"
import { errorKey } from "@/lib/error-message"
import { initials } from "@/lib/person"

export const Route = createFileRoute("/app/t/$treeId/members")({
  loader: async ({ params }) => {
    const [members, tree] = await Promise.all([
      listMembers({ data: { treeId: params.treeId } }),
      getTreeData({ data: { treeId: params.treeId } }),
    ])
    return { ...members, treeName: tree.tree.name }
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

function InviteDialog({ treeId }: { treeId: string }) {
  const { t } = useT()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<Role>("viewer")
  const [pending, setPending] = useState(false)
  const [link, setLink] = useState<{ url: string; email: string } | null>(null)
  const [copied, setCopied] = useState(false)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setLink(null)
          setCopied(false)
        }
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
            <InputGroup>
              <InputGroupInput readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  aria-label={t("common.copy")}
                  onClick={async () => {
                    await navigator.clipboard.writeText(link.url)
                    setCopied(true)
                    toast.success(t("sharing.linkCopied"))
                  }}
                >
                  {copied ? <CheckIcon /> : <CopyIcon />}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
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

function Confirm({
  trigger,
  title,
  body,
  action,
  onConfirm,
}: {
  trigger: React.ReactElement
  title: string
  body: string
  action: string
  onConfirm: () => Promise<void>
}) {
  const { t } = useT()
  return (
    <AlertDialog>
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void onConfirm()}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function MembersPage() {
  const data = Route.useLoaderData()
  const { treeId } = Route.useParams()
  const { t } = useT()
  const router = useRouter()
  const isOwner = data.role === "owner"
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
            <ItemContent className="min-w-0">
              <ItemTitle className="max-w-full truncate">
                {member.name}
                {member.userId === data.me && <span className="font-normal text-muted-foreground">({t("sharing.you")})</span>}
              </ItemTitle>
              <ItemDescription className="truncate">{member.email}</ItemDescription>
            </ItemContent>
            <ItemActions>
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
            <ItemContent className="min-w-0">
              <ItemTitle className="max-w-full truncate">{invite.email}</ItemTitle>
              <ItemDescription>
                {t("sharing.pending")} · {t(`roles.${invite.role}`)}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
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
              <FieldDescription>{t("trees.deleteConfirm", { name: data.treeName })}</FieldDescription>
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
                  if (await run(() => deleteTree({ data: { treeId } }))) await router.navigate({ to: "/app" })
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
            if (await run(() => removeMember({ data: { treeId, userId: data.me } }))) await router.navigate({ to: "/app" })
          }}
        />
      )}
    </main>
  )
}
