import { ArrowRightIcon, BotIcon, TreesIcon, UsersRoundIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Fragment, type ComponentType } from "react"
import { FamilyStage } from "@/components/landing/family-stage"
import { BrandMark } from "@/lib/layout.shared"
import { appName, githubUrl, siteDescription, siteImage, siteUrl } from "@/lib/shared"

const homeTitle = `${appName}: a family tree your whole family keeps together`

export const metadata: Metadata = {
  title: { absolute: homeTitle },
  alternates: { canonical: "/" },
  // Page-level openGraph replaces the layout's, so it's complete here.
  openGraph: { type: "website", siteName: appName, locale: "en_US", url: "/", title: homeTitle, description: siteDescription, images: [siteImage] },
  twitter: { card: "summary_large_image", title: homeTitle, description: siteDescription, images: [siteImage] },
}

// Everything deeper lives in the docs. Each point links to the page that
// explains it instead of explaining it here.
const POINTS: { href: string; title: string; line: string; icon: ComponentType<{ className?: string }> }[] = [
  { href: "/docs/tree", title: "Everyone on one canvas", line: "Generations top to bottom, partners side by side, smooth lines between.", icon: TreesIcon },
  { href: "/docs/sharing", title: "Shared with your family", line: "Invite relatives as viewers or editors. Every tree stays private.", icon: UsersRoundIcon },
  { href: "/docs/mcp", title: "Agents can help", line: "Claude and other agents read and add relatives over MCP.", icon: BotIcon },
]

const HEADLINE = "A family tree your whole family keeps together".split(" ")

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: appName,
  description: siteDescription,
  url: siteUrl,
  image: `${siteUrl}${siteImage.url}`,
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Linux (Docker)",
  author: { "@type": "Person", name: "Zakiego", url: "https://zakiego.com" },
  sameAs: githubUrl,
}

export default function HomePage() {
  return (
    <main className="lp-main" id="main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="lp-wrap lp-hero">
        <p className="lp-experimental">Experimental</p>
        <div className="lp-intro">
          <h1 className="lp-h1">
            {HEADLINE.map((word, i) => (
              <Fragment key={i}>
                {i > 0 ? " " : null}
                <span className="lp-word" style={{ animationDelay: `${i * 40}ms` }}>
                  {word}
                </span>
              </Fragment>
            ))}
          </h1>
          <div className="lp-intro-side">
            <p className="lp-lede">Every card knows what to call each relative, from Kakek to Sepupu</p>
            <div className="lp-cta-row">
              <Link href="/docs" className="lp-cta">
                Read the docs
              </Link>
              <a href="/app" className="lp-cta lp-cta-ghost">
                Open the app
              </a>
            </div>
          </div>
        </div>
        <div className="lp-stagebox">
          <div className="lp-stage-bar" aria-hidden="true">
            <span>Fig 0.1 · Family canvas</span>
            <span className="lp-live">
              <span className="lp-live-dot" />
              Demo
            </span>
          </div>
          <div className="lp-stage">
            <span className="lp-cross" data-at="tl" aria-hidden="true" />
            <span className="lp-cross" data-at="tr" aria-hidden="true" />
            <span className="lp-cross" data-at="bl" aria-hidden="true" />
            <span className="lp-cross" data-at="br" aria-hidden="true" />
            <FamilyStage />
          </div>
        </div>
      </section>

      <hr className="lp-rule" />

      <section className="lp-wrap lp-section" aria-labelledby="does">
        <h2 id="does" className="lp-h2">
          One tree <span className="lp-h2-dim">for the whole family</span>
        </h2>
        <ul className="lp-bento">
          {POINTS.map(({ href, title, line, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="lp-card">
                <span className="lp-art-box" aria-hidden="true">
                  <Icon className="size-6" />
                </span>
                <div>
                  <h3 className="lp-card-title">
                    {title}
                    <ArrowRightIcon aria-hidden="true" className="lp-card-arrow size-4" />
                  </h3>
                  <p className="lp-card-text">{line}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <hr className="lp-rule" />

      <section className="lp-wrap lp-close" aria-labelledby="close">
        <svg className="lp-close-rings" viewBox="-400 -400 800 800" aria-hidden="true">
          {[
            "M0 -260C0 -80 -220 -120 -220 120",
            "M0 -260C0 -80 220 -120 220 120",
            "M-220 120C-220 260 -330 220 -330 380",
            "M-220 120C-220 260 -110 220 -110 380",
            "M220 120C220 260 330 220 330 380",
          ].map((d, i) => (
            <path key={d} d={d} fill="none" strokeWidth={1} strokeDasharray={i === 2 ? "3 9" : undefined} className={i === 2 ? "lp-ring-dash" : undefined} />
          ))}
        </svg>
        <span className="lp-close-mark" aria-hidden="true">
          <BrandMark />
        </span>
        <h2 id="close" className="lp-h2">
          Start your family tree
        </h2>
        <div className="lp-cta-row">
          <Link href="/docs" className="lp-cta lp-cta-big">
            Read the docs
          </Link>
          <Link href="/docs/self-hosting" className="lp-cta lp-cta-ghost lp-cta-big">
            Host it yourself
          </Link>
        </div>
      </section>

      <hr className="lp-rule" />
    </main>
  )
}
