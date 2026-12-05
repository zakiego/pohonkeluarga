import type { Viewport } from "next"
import Link from "next/link"
import "@/components/landing/landing.css"
import { inter } from "@/lib/landing-fonts"
import { BrandMark } from "@/lib/layout.shared"
import { appName, githubUrl } from "@/lib/shared"

// The landing page: always dark, after Linear (see
// components/landing/landing.css). The docs keep fumadocs' own chrome.
export const viewport: Viewport = {
  themeColor: "#08090a",
  colorScheme: "dark",
}

const GITHUB_URL = githubUrl

const FOOTER_LINKS = [
  { href: "/docs", text: "Docs" },
  { href: "/docs/changelog", text: "Changelog" },
  { href: GITHUB_URL, text: "GitHub", external: true },
  { href: "/llms.txt", text: "llms.txt" },
]

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <div className={`${inter.variable} dark lp-root`}>
      <a href="#main" className="lp-skip">
        Skip to content
      </a>
      <header className="lp-header">
        <div className="lp-header-in">
          <Link href="/" className="lp-brand">
            <BrandMark />
            {appName}
          </Link>
          <nav aria-label="Main" className="lp-navs">
            <Link href="/docs" className="lp-nav">
              Docs
            </Link>
            <a href={GITHUB_URL} className="lp-nav lp-nav-out">
              GitHub <span aria-hidden="true">↗</span>
            </a>
            {/* The app is on the same host, not a page of this site, so it's
                a plain link with no client-side routing. */}
            <a href="/app" className="lp-nav">
              Open the app
            </a>
          </nav>
        </div>
      </header>
      {children}
      <footer className="lp-footer">
        <p>
          <span className="font-mono">pohonkeluarga.zakiego.com</span>
          <span aria-hidden="true"> · </span>
          built by <a href="https://zakiego.com">Zakiego</a>
        </p>
        <nav aria-label="Footer">
          {FOOTER_LINKS.map((l) =>
            l.external ? (
              <a key={l.href} href={l.href}>
                {l.text} <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <Link key={l.href} href={l.href}>
                {l.text}
              </Link>
            ),
          )}
        </nav>
      </footer>
    </div>
  )
}
