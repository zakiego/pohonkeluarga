import { defaultLocale, isLocale, locales, translate, type Locale } from "@/i18n/format"

// The reply when the server fails before React can render anything. It's one
// small HTML file with its styles inline and no script, so it shows even when
// the app's own assets or database are the thing that broke. The landing page
// and the docs are static files served before the app, so they keep working.

function localeOf(request: Request): Locale {
  const cookie = request.headers.get("cookie") ?? ""
  const saved = /(?:^|;\s*)locale=([^;]+)/.exec(cookie)?.[1]
  if (isLocale(saved)) return saved
  const accepted = (request.headers.get("accept-language") ?? "")
    .split(",")
    .map((part) => part.split(";")[0]!.trim().slice(0, 2).toLowerCase())
  return accepted.find((tag): tag is Locale => (locales as readonly string[]).includes(tag)) ?? defaultLocale
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

// The app's own tokens from styles.css, light then dark.
const styles = `
:root{color-scheme:light dark;--bg:oklch(0.9875 0 0);--fg:oklch(0.145 0 0);--muted:oklch(0.556 0 0);--border:oklch(0.145 0 0/10%);--primary:oklch(0.47 0.095 158);--on-primary:oklch(0.985 0 0)}
@media (prefers-color-scheme:dark){:root{--bg:oklch(0.13 0 0);--fg:oklch(0.985 0 0);--muted:oklch(0.708 0 0);--border:oklch(1 0 0/10%);--primary:oklch(0.76 0.11 158);--on-primary:oklch(0.16 0.02 158)}}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:var(--bg);color:var(--fg);font:14px/1.5 "Inter Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:24rem;display:flex;flex-direction:column;align-items:center;gap:16px;text-align:center}
svg{width:32px;height:32px;color:var(--primary)}
h1{margin:0;font-size:18px;font-weight:600;line-height:1.3;text-wrap:balance}
p{margin:0;color:var(--muted);text-wrap:pretty}
nav{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:8px}
a{display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:8px;border:1px solid var(--border);color:var(--fg);text-decoration:none;font-weight:500}
a:hover{background:color-mix(in oklch,var(--fg) 5%,transparent)}
a:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
a.primary{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
a.primary:hover{background:color-mix(in oklch,var(--primary) 90%,var(--fg))}
`

// The brand mark from components/brand-mark.tsx.
const mark = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 7.5C12 13 6 12 6 17.5M12 7.5C12 13 18 12 18 17.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="5" r="3" fill="currentColor"/><circle cx="6" cy="19" r="2.5" fill="currentColor" fill-opacity="0.55"/><circle cx="18" cy="19" r="2.5" fill="currentColor" fill-opacity="0.55"/></svg>`

export function fallbackHtml(request: Request): string {
  const locale = localeOf(request)
  const t = (key: Parameters<typeof translate>[1]) => escapeHtml(translate(locale, key))
  const url = new URL(request.url)
  // Trying again is a plain link back to the same address, so it works with
  // scripts off and never repeats a form post.
  const retry = escapeHtml(url.pathname + url.search)
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${t("page.unavailableTitle")}</title>
<style>${styles}</style>
</head>
<body>
<main>
${mark}
<h1>${t("page.unavailableTitle")}</h1>
<p>${t("page.unavailableBody")}</p>
<nav>
<a class="primary" href="${retry}">${t("page.retry")}</a>
<a href="/">${t("page.home")}</a>
<a href="/docs">${t("page.docs")}</a>
</nav>
</main>
</body>
</html>
`
}

// A browser asking for a page gets the HTML page. Server function calls, the
// MCP endpoint and other API clients get a short JSON body they can parse.
export function fallbackResponse(request: Request): Response {
  const headers = { "cache-control": "no-store", "retry-after": "30" }
  const wantsPage = (request.headers.get("accept") ?? "").includes("text/html")
  if (!wantsPage) return Response.json({ error: "unavailable" }, { status: 503, headers })
  return new Response(request.method === "HEAD" ? null : fallbackHtml(request), {
    status: 503,
    headers: { ...headers, "content-type": "text/html; charset=utf-8" },
  })
}

// Runs the app for one request. A thrown Response is still an answer and
// passes through; any other error is logged with the request it broke and
// answered with the fallback.
export async function withFallback(request: Request, run: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof Response) throw error
    console.error(`[server] ${request.method} ${new URL(request.url).pathname} failed:`, error)
    return fallbackResponse(request)
  }
}
