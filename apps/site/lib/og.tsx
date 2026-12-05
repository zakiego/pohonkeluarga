import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

// Social cards, 1200 x 630, in the landing's dark tokens (after Linear, see
// components/landing/landing.css): light text on #08090a, Geist for words,
// Geist Mono for the domain. Satori can't read CSS variables, so the values
// are copied here.
const INK = "#08090a" // page
const PAPER = "#f7f8f8" // text, and the mark's tile
const MUTED = "#8a8f98" // dim text
const RULE = "#23252a" // line

export const ogSize = { width: 1200, height: 630 }

async function font(file: string) {
  return readFile(join(process.cwd(), "node_modules/geist/dist/fonts", file))
}

export async function ogImage({ title, description, kicker }: { title: string; description: string; kicker: string }) {
  const [semibold, regular, mono] = await Promise.all([
    font("geist-sans/Geist-SemiBold.ttf"),
    font("geist-sans/Geist-Regular.ttf"),
    font("geist-mono/GeistMono-Regular.ttf"),
  ])
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 72, background: INK, color: PAPER, fontFamily: "Geist" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <svg width="64" height="64" viewBox="0 0 24 24">
          <rect width="24" height="24" rx="6" fill="#1f6b4f" />
          <path d="M12 8C12 12.5 7.5 12 7.5 16.2M12 8C12 12.5 16.5 12 16.5 16.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <circle cx="12" cy="6.2" r="2.4" fill="#fff" />
          <circle cx="7.5" cy="17.6" r="2" fill="#fff" fillOpacity="0.7" />
          <circle cx="16.5" cy="17.6" r="2" fill="#fff" fillOpacity="0.7" />
        </svg>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 600, letterSpacing: "-0.02em" }}>Pohon Keluarga</div>
        <div style={{ display: "flex", fontSize: 32, color: MUTED, marginLeft: 8 }}>{kicker}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24, marginTop: "auto" }}>
        <div style={{ display: "flex", fontSize: title.length > 40 ? 64 : 76, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1.05, maxWidth: 1000 }}>
          {title}
        </div>
        <div style={{ display: "flex", fontSize: 34, color: MUTED, lineHeight: 1.35, maxWidth: 980 }}>{description}</div>
      </div>
      <div style={{ display: "flex", marginTop: 48, paddingTop: 28, borderTop: `2px solid ${RULE}`, fontFamily: "Geist Mono", fontSize: 30, color: MUTED }}>
        pohonkeluarga.zakiego.com
      </div>
    </div>,
    {
      ...ogSize,
      fonts: [
        { name: "Geist", data: semibold, weight: 600, style: "normal" },
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist Mono", data: mono, weight: 400, style: "normal" },
      ],
    },
  )
}
