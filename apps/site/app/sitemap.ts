import type { MetadataRoute } from "next"
import { source } from "@/lib/source"
import { siteUrl } from "@/lib/shared"

export const dynamic = "force-static"

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${siteUrl}/` },
    { url: `${siteUrl}/download/` },
    // Pages are folders (trailingSlash), so the canonical URL ends with a slash.
    ...source.getPages().map((page) => ({ url: `${siteUrl}${page.url}/` })),
  ]
}
