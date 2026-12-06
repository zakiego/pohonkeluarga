import { useEffect, useMemo, useState } from "react"
import { SearchIcon } from "lucide-react"
import { PersonAvatar } from "@/components/person-avatar"
import { usePersonName } from "@/components/person-name"
import { Button } from "@/components/ui/button"
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Kbd } from "@/components/ui/kbd"
import { useT } from "@/i18n/context"
import { lifespan } from "@/lib/person"
import { isMacPlatform, isSearchShortcut } from "@/lib/search-shortcut"
import type { Family } from "./family"

// Whether this browser runs on Apple hardware, known only after the page
// mounts so the server render and the first client render agree.
function useMac(): boolean | null {
  const [mac, setMac] = useState<boolean | null>(null)
  useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
    setMac(isMacPlatform(nav.userAgentData?.platform || nav.platform || nav.userAgent))
  }, [])
  return mac
}

// Find someone in the tree by name or nickname and put them in the center.
// Opens from the header button, or with Command+F (Ctrl+F off a Mac), since
// the browser's own find can't read names drawn on the canvas.
export function PersonSearch({
  family,
  disabled,
  onPick,
}: {
  family: Family
  // Another sheet or dialog is open, so the keys stay the browser's.
  disabled: boolean
  onPick: (id: string) => void
}) {
  const { t } = useT()
  const nameOf = usePersonName()
  const mac = useMac()
  const [open, setOpen] = useState(false)
  // A fresh list each time it opens, so the last search doesn't linger.
  const [session, setSession] = useState(0)

  useEffect(() => {
    if (disabled || mac === null) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || !isSearchShortcut(event, mac!)) return
      event.preventDefault()
      setSession((n) => n + 1)
      setOpen(true)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [disabled, mac])

  const people = useMemo(
    () => [...family.people].sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
    [family.people, nameOf],
  )

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={t("tree.search")}
        aria-keyshortcuts={mac === null ? undefined : mac ? "Meta+F" : "Control+F"}
        className="max-sm:size-8 max-sm:p-0!"
        onClick={() => {
          setSession((n) => n + 1)
          setOpen(true)
        }}
      >
        <SearchIcon data-icon="inline-start" />
        <span className="hidden sm:inline">{t("tree.search")}</span>
        {mac !== null && (
          <Kbd aria-hidden className="hidden md:inline-flex">
            {mac ? "⌘F" : "Ctrl F"}
          </Kbd>
        )}
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title={t("tree.search")} description={t("tree.searchHint")}>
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
                    setOpen(false)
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
    </>
  )
}
