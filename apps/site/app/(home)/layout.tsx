import type { Viewport } from "next"
import Link from "next/link"
import "@/components/landing/home.css"
import { BrandMark } from "@/lib/layout.shared"
import { appName, githubUrl } from "@/lib/shared"

// The landing page: bright, in the app's own colors (components/landing/home.css).
// The docs keep fumadocs' own chrome.
export const viewport: Viewport = {
  themeColor: "#f6f6f4",
  colorScheme: "light",
}

const FOOTER_LINKS = [
  { href: "/docs", text: "Docs" },
  { href: "/docs/changelog", text: "Changelog" },
  { href: "/download", text: "Download" },
  { href: githubUrl, text: "GitHub", external: true },
  { href: "/llms.txt", text: "llms.txt" },
]

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <div className="hp-root">
      <a href="#main" className="hp-skip">
        Skip to content
      </a>
      <header className="hp-header">
        <div className="hp-wrap hp-header-in">
          <Link href="/" className="hp-brand">
            <BrandMark />
            {appName}
          </Link>
          <nav aria-label="Main" className="contents">
            <Link href="/docs" className="hp-nav">
              Docs
            </Link>
            <a href={githubUrl} className="hp-nav hp-nav-out">
              GitHub <span aria-hidden="true">↗</span>
            </a>
            <Link href="/download" className="hp-nav hp-nav-wide">
              Download
            </Link>
            {/* The app is on the same host, not a page of this site, so it's
                a plain link with no client-side routing. */}
            <a href="/app" className="hp-btn hp-btn-primary">
              Open the app
            </a>
          </nav>
        </div>
      </header>
      {children}
      <footer className="hp-wrap hp-footer">
        <p>
          <span className="font-mono">pohonkeluarga.zakiego.com</span>
          <span aria-hidden="true"> · </span>
          built by{" "}<a href="https://zakiego.com">Zakiego</a>
        </p>
        <nav aria-label="Footer">
          {FOOTER_LINKS.map((l) =>
            l.external ? (
              <a key={l.href} href={l.href}>
                {l.text} <span aria-hidden="true">↗</span>
              </a>
            ) : l.href.endsWith(".txt") ? (
              <a key={l.href} href={l.href}>
                {l.text}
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
