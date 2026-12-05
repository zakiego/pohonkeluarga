import { Link, Outlet, createFileRoute, redirect, useRouter } from "@tanstack/react-router"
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
import { getViewer } from "@/functions/trees"
import { useT } from "@/i18n/context"
import { locales } from "@/i18n/format"
import { setLocale } from "@/i18n/locale"
import { authClient } from "@/lib/auth-client"
import { initials } from "@/lib/person"

export const Route = createFileRoute("/app")({
  beforeLoad: async ({ location }) => {
    const viewer = await getViewer()
    if (!viewer) throw redirect({ to: "/login", search: { next: location.href } })
    return { viewer }
  },
  component: AppLayout,
})

const localeNames = { id: "Bahasa Indonesia", en: "English" } as const

function AppLayout() {
  const { viewer } = Route.useRouteContext()
  const { t, locale } = useT()
  const router = useRouter()
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur">
        <Link to="/app" className="flex items-center gap-2 text-sm font-semibold">
          <BrandMark />
          <span className="hidden sm:inline">{t("meta.app")}</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={viewer.name} className="rounded-full" />}>
              <Avatar className="size-7">
                <AvatarFallback className="text-xs font-semibold">{initials(viewer.name)}</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex flex-col">
                  <span className="truncate text-sm font-medium text-foreground">{viewer.name}</span>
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
        </div>
      </header>
      <Outlet />
    </div>
  )
}
