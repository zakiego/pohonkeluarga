import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { NotFound, RouteError } from "@/components/route-error"
import { Toaster } from "@/components/ui/toast"
import { I18nProvider } from "@/i18n/context"
import { getLocale } from "@/i18n/locale"
import appCss from "../styles.css?url"

// Sets the dark class before first paint so a dark system never flashes light.
// data-cfasync keeps Cloudflare Rocket Loader from deferring it.
const themeScript = `try{if(matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.classList.add("dark")}catch(e){}`

export const Route = createRootRoute({
  loader: async () => ({ locale: await getLocale() }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Pohon Keluarga" },
      // The app is behind a login, so search engines get the landing page only.
      { name: "robots", content: "noindex" },
      { name: "theme-color", content: "#fbfbfb", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#090909", media: "(prefers-color-scheme: dark)" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/app/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  component: Root,
  errorComponent: RouteError,
  notFoundComponent: NotFound,
  shellComponent: RootDocument,
})

function Root() {
  return (
    <>
      <Toaster />
      <Outlet />
    </>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  const locale = Route.useLoaderData({ select: (data) => data?.locale }) ?? "id"
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script data-cfasync="false" dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        {/* Here rather than in Root, so the root error page is translated too. */}
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <Scripts />
      </body>
    </html>
  )
}
