import { useMemo } from "react"
import { PersonAvatar } from "@/components/person-avatar"
import { usePersonName } from "@/components/person-name"
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { useT } from "@/i18n/context"
import { lifespan } from "@/lib/person"
import type { Family } from "./family"

// A dialog that picks one person from the tree by name or nickname.
export function PersonPicker({
  family,
  open,
  onOpenChange,
  title,
  description,
  exclude,
  session,
  onPick,
}: {
  family: Family
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  // Someone who can't be picked here, like the person asking.
  exclude?: string | null
  // A new value clears the last search, so bump it each time the dialog opens.
  session?: number
  onPick: (id: string) => void
}) {
  const { t } = useT()
  const nameOf = usePersonName()
  const people = useMemo(
    () => family.people.filter((p) => p.id !== exclude).sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
    [family.people, nameOf, exclude],
  )

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <Command key={session}>
        <CommandInput placeholder={t("person.search")} autoFocus />
        <CommandList className="max-h-[min(24rem,60dvh)]">
          <CommandEmpty className="empty:py-0">{t("person.noResults")}</CommandEmpty>
          <CommandGroup>
            {people.map((p) => (
              <CommandItem
                key={p.id}
                value={p.id}
                keywords={p.nicknames}
                // The list picks one person, so the checkmark slot goes and
                // the years sit at the right edge.
                className="[&>svg:last-child]:hidden"
                onSelect={() => {
                  onOpenChange(false)
                  onPick(p.id)
                }}
              >
                <PersonAvatar person={p} className="size-6 text-[10px]" />
                <span className="truncate">{nameOf(p)}</span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{lifespan(p)}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
