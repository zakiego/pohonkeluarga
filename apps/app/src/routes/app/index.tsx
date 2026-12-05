import { useState } from "react"
import { Link, createFileRoute, useRouter } from "@tanstack/react-router"
import { ChevronRightIcon, PlusIcon, TreesIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { createTree, listTrees } from "@/functions/trees"
import { DevDataToggle, useDevFixture } from "@/components/dev-data-toggle"
import { useT } from "@/i18n/context"
import { errorKey } from "@/lib/error-message"

export const Route = createFileRoute("/app/")({
  loader: () => listTrees(),
  component: TreesPage,
})

function NewTreeDialog({ trigger }: { trigger: React.ReactElement }) {
  const { t } = useT()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("trees.new")}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault()
            const name = String(new FormData(event.currentTarget).get("name") ?? "").trim()
            if (!name) return
            setPending(true)
            try {
              const { id } = await createTree({ data: { name } })
              setOpen(false)
              await router.navigate({ to: "/app/t/$treeId", params: { treeId: id } })
            } catch (error) {
              toast.error(t(errorKey(error)))
            } finally {
              setPending(false)
            }
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="tree-name">{t("trees.name")}</FieldLabel>
              <Input id="tree-name" name="name" placeholder={t("trees.namePlaceholder")} maxLength={80} required autoFocus />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner data-icon="inline-start" />}
              {t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TreesPage() {
  const loaded = Route.useLoaderData()
  const trees = useDevFixture(loaded, (fixtures, mode) => fixtures.fixtureTrees(mode) as typeof loaded)
  const { t } = useT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <DevDataToggle />
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-lg font-semibold">{t("trees.title")}</h1>
        {trees.length > 0 && (
          <NewTreeDialog
            trigger={
              <Button size="sm">
                <PlusIcon data-icon="inline-start" />
                {t("trees.new")}
              </Button>
            }
          />
        )}
      </div>
      {trees.length === 0 ? (
        <Empty className="rounded-xl border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TreesIcon />
            </EmptyMedia>
            <EmptyTitle>{t("trees.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("trees.emptyBody")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <NewTreeDialog
              trigger={
                <Button>
                  <PlusIcon data-icon="inline-start" />
                  {t("trees.new")}
                </Button>
              }
            />
          </EmptyContent>
        </Empty>
      ) : (
        <ItemGroup className="gap-2">
          {trees.map((tree) => (
            <Item key={tree.id} variant="outline" className="bg-card" render={<Link to="/app/t/$treeId" params={{ treeId: tree.id }} />}>
              <ItemContent>
                <ItemTitle>{tree.name}</ItemTitle>
                <ItemDescription>
                  {t("trees.people", { count: tree.people })} · {t(`roles.${tree.role}`)}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <ChevronRightIcon className="size-4 text-muted-foreground" />
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </main>
  )
}
