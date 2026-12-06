import type { ReactNode } from "react"
import { Link, useRouteContext, useRouter } from "@tanstack/react-router"
import { CheckIcon, LanguagesIcon, LogOutIcon, SettingsIcon } from "lucide-react"
import { BrandMark } from "@/components/brand-mark"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useT } from "@/i18n/context"
import { locales } from "@/i18n/format"
import { setLocale } from "@/i18n/locale"
import { authClient } from "@/lib/auth-client"
import { initials } from "@/lib/person"

const localeNames = { id: "Bahasa Indonesia", en: "English" } as const

// The app's one top bar: the mark, then whatever the page puts there (a tree
// name and its actions), then the account menu. A page with its own context
// passes it in, so a phone never stacks two bars above the content. A page
// open to visitors without an account (a shared tree) leaves the account
// menu out and points the mark at the home page.
export function AppHeader({ title, actions, account = true }: { title?: ReactNode; actions?: ReactNode; account?: boolean }) {
  const { t } = useT()
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur">
      <Link to={account ? "/app" : "/"} aria-label={t("meta.app")} className="flex shrink-0 items-center gap-2 text-sm font-semibold">
        <BrandMark />
        <span className="hidden sm:inline">{t("meta.app")}</span>
      </Link>
      {title && (
        <>
          <span aria-hidden className="shrink-0 text-sm text-muted-foreground/60">
            /
          </span>
          <div className="flex min-w-0 items-center gap-1.5">{title}</div>
        </>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {actions}
        {account && <AccountMenu />}
      </div>
    </header>
  )
}

function AccountMenu() {
  const { viewer } = useRouteContext({ from: "/app" })
  const { t, locale } = useT()
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={viewer.name} className="rounded-full" />}>
        <Avatar className="size-7">
          <AvatarFallback className="text-xs font-semibold">{initials(viewer.name)}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col">
            <span className="truncate text-foreground">{viewer.name}</span>
            <span className="truncate text-xs font-normal">{viewer.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link to="/app/settings" />}>
            <SettingsIcon />
            {t("settings.title")}
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <LanguagesIcon />
              {t("settings.language")}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuGroup>
                {locales.map((l) => (
                  <DropdownMenuItem
                    key={l}
                    onClick={async () => {
                      await setLocale({ data: { locale: l } })
                      await router.invalidate()
                    }}
                  >
                    {localeNames[l]}
                    {l === locale && <CheckIcon className="ml-auto" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={async () => {
              await authClient.signOut()
              await router.invalidate()
              await router.navigate({ to: "/login", search: { next: "/app" } })
            }}
          >
            <LogOutIcon />
            {t("auth.signOut")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
