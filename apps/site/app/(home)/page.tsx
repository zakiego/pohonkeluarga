import { ArrowRightIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { FamilyStage } from "@/components/landing/family-stage"
import { appName, githubUrl, siteDescription, siteImage, siteUrl } from "@/lib/shared"

const homeTitle = `${appName}: a family tree your whole family keeps together`

export const metadata: Metadata = {
  title: { absolute: homeTitle },
  alternates: { canonical: "/" },
  // Page-level openGraph replaces the layout's, so it's complete here.
  openGraph: { type: "website", siteName: appName, locale: "en_US", url: "/", title: homeTitle, description: siteDescription, images: [siteImage] },
  twitter: { card: "summary_large_image", title: homeTitle, description: siteDescription, images: [siteImage] },
}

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

// One soft tint per person, the same formula as the app's avatars.
const tint = (hue: number) => ({ background: `oklch(0.93 0.045 ${hue})`, color: `oklch(0.38 0.08 ${hue})` })

function Person({ initials, name, kin, hue }: { initials: string; name: string; kin: string; hue: number }) {
  return (
    <div className="hp-person">
      <span className="hp-avatar" style={tint(hue)} aria-hidden="true">
        {initials}
      </span>
      <div>
        <div className="hp-person-name">{name}</div>
        <div className="hp-person-kin">{kin}</div>
      </div>
    </div>
  )
}

// The same card, seen from three seats in the demo family. Names are made up.
const SEATS = [
  { from: "Budi", kin: "Ayah", en: "his father" },
  { from: "Fajar", kin: "Paman", en: "his uncle" },
  { from: "Wahyu", kin: "Besan", en: "his co-father-in-law" },
]

const FLOATS = [
  { kin: "Kakek", en: "grandfather", hue: 60, style: { left: "-150px", top: "96px" } },
  { kin: "Sepupu", en: "cousin", hue: 95, style: { right: "-130px", top: "160px" } },
  { kin: "Mertua", en: "parent-in-law", hue: 300, style: { left: "-160px", top: "400px" } },
  { kin: "Besan", en: "co-parent-in-law", hue: 185, style: { right: "-170px", top: "470px" } },
]

function FeatureCard({ href, title, text, art }: { href: string; title: string; text: string; art: ReactNode }) {
  return (
    <li>
      <Link href={href} className="hp-card">
        <div className="hp-card-art" aria-hidden="true">
          {art}
        </div>
        <div>
          <h3 className="hp-card-title">
            {title}
            <ArrowRightIcon aria-hidden="true" className="hp-card-arrow size-4" />
          </h3>
          <p className="hp-card-text">{text}</p>
        </div>
      </Link>
    </li>
  )
}

export default function HomePage() {
  return (
    <main id="main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="hp-hero">
        <div className="hp-wrap">
          <div className="hp-intro">
            <p className="hp-tag">Experimental</p>
            <h1 className="hp-h1">A family tree your whole family keeps together</h1>
            <p className="hp-lede">Every card knows what to call each relative, from Kakek to Sepupu</p>
            <div className="hp-cta-row">
              <a href="/app" className="hp-btn hp-btn-primary">
                Open the app
              </a>
              <Link href="/download" className="hp-btn hp-btn-ghost">
                Download the app
              </Link>
              <Link href="/docs" className="hp-btn hp-btn-ghost">
                Read the docs
              </Link>
            </div>
          </div>
          <div className="hp-window">
            {FLOATS.map((f) => (
              <span key={f.kin} className="hp-float" style={f.style} aria-hidden="true">
                <i style={tint(f.hue)} />
                {f.kin}
                <small>{f.en}</small>
              </span>
            ))}
            <div className="hp-window-bar">
              Keluarga Besar Rahman <span>· 9 orang</span>
            </div>
            <div className="hp-window-body">
              <FamilyStage />
            </div>
          </div>
        </div>
      </section>

      <section className="hp-section" aria-labelledby="seats">
        <div className="hp-wrap">
          <h2 id="seats" className="hp-h2">
            One person <span>with a different name from every seat</span>
          </h2>
          <ul className="hp-seats">
            {SEATS.map((seat) => (
              <li key={seat.from} className="hp-seat">
                <p className="hp-seat-from">
                  Seen from <b>{seat.from}</b>
                </p>
                <Person initials="H" name="Hasan" kin={seat.kin} hue={220} />
                <p className="hp-seat-from">Hasan is {seat.en}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="hp-section" aria-labelledby="does">
        <div className="hp-wrap">
          <h2 id="does" className="hp-h2">
            One tree <span>for the whole family</span>
          </h2>
          <ul className="hp-cards">
            <FeatureCard
              href="/docs/tree"
              title="Everyone on one canvas"
              text="Generations top to bottom, partners side by side, smooth lines between."
              art={
                <>
                  <Person initials="AR" name="Abdul Rahman" kin="Kakek" hue={60} />
                  <Person initials="B" name="Budi" kin="Cucu" hue={145} />
                </>
              }
            />
            <FeatureCard
              href="/docs/sharing"
              title="Shared with your family"
              text="Invite relatives as viewers or editors. Every tree stays private."
              art={
                <>
                  <div className="hp-role">
                    Rina <span>Penyunting</span>
                  </div>
                  <div className="hp-role">
                    Fajar <span>Pembaca</span>
                  </div>
                  <div className="hp-role">
                    Budi <span>Pemilik</span>
                  </div>
                </>
              }
            />
            <FeatureCard
              href="/docs/mcp"
              title="Agents can help"
              text="Claude and other agents look people up and add relatives over MCP."
              art={
                <pre className="hp-code">
                  relationship_between(Budi, Wahyu){"\n"}→ <b>Mertua</b> · Father-in-law
                </pre>
              }
            />
          </ul>
        </div>
      </section>

      <section className="hp-close" aria-labelledby="close">
        <div className="hp-wrap">
          <div className="hp-close-box">
            <h2 id="close" className="hp-h2">
              Start your family tree
            </h2>
            <div className="hp-cta-row" style={{ marginTop: 0 }}>
              <a href="/app" className="hp-btn hp-btn-primary hp-btn-big">
                Open the app
              </a>
              <Link href="/download" className="hp-btn hp-btn-ghost hp-btn-big">
                Download the app
              </Link>
              <Link href="/docs/self-hosting" className="hp-btn hp-btn-ghost hp-btn-big">
                Host it yourself
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
