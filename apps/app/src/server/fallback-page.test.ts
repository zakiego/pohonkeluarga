import { afterEach, describe, expect, it, vi } from "vitest"
import { fallbackHtml, fallbackResponse, withFallback } from "./fallback-page"

const page = (headers: Record<string, string> = {}, path = "/app/t/abc?focus=1") =>
  new Request(`https://example.com${path}`, { headers: { accept: "text/html", ...headers } })

afterEach(() => vi.restoreAllMocks())

describe("fallbackHtml", () => {
  it("speaks Indonesian by default", () => {
    const html = fallbackHtml(page())
    expect(html).toContain('<html lang="id">')
    expect(html).toContain("Pohon Keluarga belum bisa dibuka")
  })

  it("follows the locale cookie, then the browser's language", () => {
    expect(fallbackHtml(page({ cookie: "theme=x; locale=en" }))).toContain('<html lang="en">')
    expect(fallbackHtml(page({ "accept-language": "en-US,en;q=0.9" }))).toContain('<html lang="en">')
    expect(fallbackHtml(page({ cookie: "locale=id", "accept-language": "en" }))).toContain('<html lang="id">')
  })

  it("needs no script and links home, the docs and the same page", () => {
    const html = fallbackHtml(page())
    expect(html).not.toContain("<script")
    expect(html).toContain('href="/app/t/abc?focus=1"')
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/docs"')
    expect(html).toContain("prefers-color-scheme:dark")
  })

  it("escapes the address it links back to", () => {
    const html = fallbackHtml(page({}, '/app?q="><script>x</script>'))
    expect(html).not.toContain("<script>x")
  })
})

describe("fallbackResponse", () => {
  it("answers a browser with a 503 page nobody caches", async () => {
    const response = fallbackResponse(page())
    expect(response.status).toBe(503)
    expect(response.headers.get("content-type")).toContain("text/html")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(response.headers.get("retry-after")).toBe("30")
    expect(await response.text()).toContain("<!doctype html>")
  })

  it("answers an API client with JSON", async () => {
    const response = fallbackResponse(new Request("https://example.com/api/mcp", { method: "POST" }))
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: "unavailable" })
  })
})

describe("withFallback", () => {
  it("passes a good response through", async () => {
    const ok = new Response("hi")
    expect(await withFallback(page(), () => ok)).toBe(ok)
  })

  it("turns a crash into the 503 page and logs it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const crash = new Error("database file is gone")
    const response = await withFallback(page(), async () => {
      throw crash
    })
    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain("database file is gone")
    expect(log).toHaveBeenCalledWith("[server] GET /app/t/abc failed:", crash)
  })

  it("rethrows a thrown Response", async () => {
    const redirect = new Response(null, { status: 307, headers: { location: "/login" } })
    await expect(
      withFallback(page(), () => {
        throw redirect
      }),
    ).rejects.toBe(redirect)
  })
})
