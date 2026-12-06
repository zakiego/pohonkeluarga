import { ArrowLeftRightIcon, ArrowRightIcon, XIcon } from "lucide-react"
import { PersonAvatar } from "@/components/person-avatar"
import { usePersonName } from "@/components/person-name"
import { AvatarGroup } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/context"
import { kinshipKey, type Kin } from "@/lib/kinship"
import type { PersonView } from "@/lib/person"
import type { Family } from "./family"
import { PersonPicker } from "./person-picker"

// Sits on top of the canvas while it shows the line between two people: who
// they are, what the second is to the first, and the way back to the tree.
export function ConnectionBar({
  from,
  to,
  kin,
  onSwap,
  onClose,
}: {
  from: PersonView
  to: PersonView
  // What `to` is to `from`, or null when no line joins them.
  kin: Kin | null
  onSwap: () => void
  onClose: () => void
}) {
  const { t } = useT()
  const nameOf = usePersonName()
  return (
    <Item variant="outline" size="xs" className="w-auto max-w-[min(100%,28rem)] min-w-0 flex-nowrap bg-card py-1.5 pr-1.5 shadow-xs">
      <ItemMedia>
        <AvatarGroup className="*:data-[slot=avatar]:ring-card">
          <PersonAvatar person={from} className="size-7 text-[10px]" />
          <PersonAvatar person={to} className="size-7 text-[10px]" />
        </AvatarGroup>
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="w-auto min-w-0 gap-1 text-[13px]">
          <span className="truncate">{nameOf(from)}</span>
          <ArrowRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="sr-only">→</span>
          <span className="truncate">{nameOf(to)}</span>
        </ItemTitle>
        <ItemDescription className="line-clamp-1">
          {kin ? t(kinshipKey(kin, to.gender)) : t("tree.notConnected")}
        </ItemDescription>
      </ItemContent>
      <ItemActions className="gap-0.5">
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("tree.swap")} onClick={onSwap} />}>
            <ArrowLeftRightIcon />
          </TooltipTrigger>
          <TooltipContent>{t("tree.swap")}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={<Button variant="ghost" size="icon-sm" aria-label={t("tree.closeConnection")} onClick={onClose} />}
          >
            <XIcon />
          </TooltipTrigger>
          <TooltipContent>{t("tree.closeConnection")}</TooltipContent>
        </Tooltip>
      </ItemActions>
    </Item>
  )
}

// Picks the other end of a connection from the focus, from the focus's own
// details.
export function ConnectionPicker({
  family,
  focusId,
  picker,
  onOpenChange,
  onPick,
}: {
  family: Family
  focusId: string
  picker: { open: boolean; session: number }
  onOpenChange: (open: boolean) => void
  onPick: (id: string) => void
}) {
  const { t } = useT()
  const nameOf = usePersonName()
  const focus = family.byId.get(focusId)
  return (
    <PersonPicker
      family={family}
      open={picker.open}
      onOpenChange={onOpenChange}
      session={picker.session}
      title={t("tree.connectionTo")}
      description={t("tree.connectionHint", { name: focus ? nameOf(focus) : "" })}
      exclude={focusId}
      onPick={onPick}
    />
  )
}
