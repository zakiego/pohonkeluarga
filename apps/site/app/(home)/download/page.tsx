import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { DownloadButton } from "@/components/landing/download-button"
import { desktopDownloads as dl, desktopVersion } from "@/lib/desktop"
import { appName, siteImage } from "@/lib/shared"

const title = "Download"
const description = `${appName} for macOS, Windows and Linux. A native app that shows your family trees and signs in from your browser.`

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/download/" },
  openGraph: { type: "website", siteName: appName, locale: "en_US", url: "/download/", title: `${title} · ${appName}`, description, images: [siteImage] },
  twitter: { card: "summary_large_image", title: `${title} · ${appName}`, description, images: [siteImage] },
}

function Platform({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <li className="hp-dl-card">
      <div>
        <h3 className="hp-card-title">{name}</h3>
        <p className="hp-card-text">{note}</p>
      </div>
      <div className="hp-dl-files">{children}</div>
    </li>
  )
}

export default function DownloadPage() {
  return (
    <main id="main">
      <section className="hp-hero">
        <div className="hp-wrap">
          <div className="hp-intro">
            <p className="hp-tag">Desktop {desktopVersion}</p>
            <h1 className="hp-h1">{appName} on your desktop</h1>
            <p className="hp-lede">A native app for your family trees. Sign in by approving it in your browser</p>
            <div className="hp-cta-row">
              <DownloadButton downloads={dl} />
              <Link href="/docs/desktop" className="hp-btn hp-btn-ghost hp-btn-big">
                Read the guide
              </Link>
            </div>
          </div>
          <div className="hp-window hp-dl-shot">
            {/* A screenshot of the macOS app, on the demo family. */}
            <img src="/desktop/app-window.webp" width={1200} height={800} alt="The Pohon Keluarga desktop app showing a family tree of three generations" />
          </div>
        </div>
      </section>

      <section id="platforms" className="hp-section" aria-labelledby="every">
        <div className="hp-wrap">
          <h2 id="every" className="hp-h2">
            Every platform <span>from one release</span>
          </h2>
          <ul className="hp-cards">
            <Platform name="macOS" note="One app for Apple silicon and Intel">
              <a href={dl.mac} className="hp-btn hp-btn-ghost">
                Download .dmg
              </a>
              <pre className="hp-code">curl -fsSL {dl.installScript} | sh</pre>
            </Platform>
            <Platform name="Windows" note="64-bit, with an installer">
              <a href={dl.windows} className="hp-btn hp-btn-ghost">
                Download installer
              </a>
            </Platform>
            <Platform name="Linux" note="64-bit, for Debian, Ubuntu, Fedora and others">
              <a href={dl.deb} className="hp-btn hp-btn-ghost">
                Download .deb
              </a>
              <a href={dl.rpm} className="hp-btn hp-btn-ghost">
                Download .rpm
              </a>
            </Platform>
          </ul>
          <p className="hp-dl-meta">
            Version {desktopVersion}
            <span aria-hidden="true"> · </span>
            <a href={dl.releaseNotes}>
              Release notes <span aria-hidden="true">↗</span>
            </a>
            <span aria-hidden="true"> · </span>
            <a href={dl.allReleases}>
              All releases <span aria-hidden="true">↗</span>
            </a>
            <span aria-hidden="true"> · </span>
            <Link href="/docs/desktop">
              Install and sign in <span aria-hidden="true">→</span>
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}
