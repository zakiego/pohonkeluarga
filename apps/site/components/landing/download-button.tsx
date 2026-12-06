"use client"

import { useEffect, useState } from "react"
import type { DesktopDownloads } from "@/lib/desktop"

type Platform = "mac" | "windows" | "linux"

const LABELS: Record<Platform, string> = {
  mac: "Download for macOS",
  windows: "Download for Windows",
  linux: "Download for Linux",
}

function detect(): Platform | null {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const p = `${nav.userAgentData?.platform ?? ""} ${navigator.userAgent}`.toLowerCase()
  if (/iphone|ipad|android/.test(p)) return null
  if (p.includes("mac")) return "mac"
  if (p.includes("win")) return "windows"
  if (p.includes("linux") || p.includes("x11")) return "linux"
  return null
}

// The big button picks the visitor's system once the page runs. Before that,
// and on phones, it points at the list of platforms below.
export function DownloadButton({ downloads }: { downloads: DesktopDownloads }) {
  const [platform, setPlatform] = useState<Platform | null>(null)
  useEffect(() => setPlatform(detect()), [])
  const href = platform === "mac" ? downloads.mac : platform === "windows" ? downloads.windows : platform === "linux" ? downloads.deb : "#platforms"
  return (
    <a href={href} className="hp-btn hp-btn-primary hp-btn-big">
      {platform ? LABELS[platform] : "Download"}
    </a>
  )
}
