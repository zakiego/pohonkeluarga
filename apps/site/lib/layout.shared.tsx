import type { BaseLayoutProps, LinkItemType } from "fumadocs-ui/layouts/shared"
import { LogInIcon } from "lucide-react"
import { appName } from "./shared"

// The mark: one person whose line splits into two smooth curves, the way the
// app's tree canvas draws a family.
export function BrandMark({ className = "size-6 shrink-0" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect width="24" height="24" rx="6" className="fill-[#1f6b4f]" />
      <path d="M12 8C12 12.5 7.5 12 7.5 16.2M12 8C12 12.5 16.5 12 16.5 16.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="6.2" r="2.4" fill="#fff" />
      <circle cx="7.5" cy="17.6" r="2" fill="#fff" fillOpacity=".7" />
      <circle cx="16.5" cy="17.6" r="2" fill="#fff" fillOpacity=".7" />
    </svg>
  )
}

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <span className="flex items-center gap-2 font-semibold tracking-tight">
          <BrandMark />
          {appName}
        </span>
      ),
    },
    links: [{ text: "Docs", url: "/docs", active: "nested-url" }, { text: "Download", url: "/download", active: "url" }, appLink],
  }
}

// The app is on the same host, not a page of this site, so it's a plain
// external link (no client-side routing into /app).
export const appLink: LinkItemType = {
  type: "icon",
  icon: <LogInIcon />,
  text: "Open the app",
  label: "Open the app",
  url: "/app",
  external: true,
}
