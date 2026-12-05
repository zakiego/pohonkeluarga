import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { I18nProvider } from "@/i18n/context"
import { getLocale } from "@/i18n/locale"
import appCss from "../styles.css?url"

export const Route = createRootRoute({
  loader: async () => ({ locale: await getLocale() }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Pohon Keluarga" },
      // The app is behind a login, so search engines get the landing page only.
      { name: "robots", content: "noindex" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/app/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  component: Root,
  shellComponent: RootDocument,
})

function Root() {
  const { locale } = Route.useLoaderData()
  return (
    <I18nProvider locale={locale}>
      <Outlet />
    </I18nProvider>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
