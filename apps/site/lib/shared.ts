import { createGetUrl } from "fumadocs-core/source"

export const appName = "Pohon Keluarga"
export const siteUrl = "https://pohonkeluarga.zakiego.com"
export const githubUrl = "https://github.com/zakiego/pohonkeluarga"
export const siteDescription =
  "A self-hosted family tree your whole family keeps together. Draw everyone on one canvas, name relatives the Indonesian way, share it with roles, and let agents help over MCP."
export const siteImage = {
  url: "/og.png?v=1",
  width: 1200,
  height: 630,
  alt: "Pohon Keluarga: a family tree your whole family keeps together",
}
export const docsRoute = "/docs"
export const docsImageRoute = "/og/docs"
export const docsContentRoute = "/llms.mdx/docs"

const getContentUrl = createGetUrl(docsContentRoute)

export function getPageMarkdownUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, "content.md"]
  return { segments, url: getContentUrl(segments, page.locale) }
}

const getImageUrl = createGetUrl(docsImageRoute)

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, "image.png"]
  return { segments, url: getImageUrl(segments, page.locale) }
}
