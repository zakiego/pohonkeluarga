import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { I18nProvider } from "@/i18n/context"
import { defaultLocale, isLocale, type Locale } from "@/i18n/format"
import { SignIn } from "./sign-in"
import "./style.css"

// The web app picks the language the same way: the first of the system's
// languages it has, else Indonesian.
function systemLocale(): Locale {
  for (const tag of navigator.languages) {
    const lang = tag.slice(0, 2).toLowerCase()
    if (isLocale(lang)) return lang
  }
  return defaultLocale
}

const locale = systemLocale()
document.documentElement.lang = locale

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider locale={locale}>
      <SignIn offline={new URLSearchParams(location.search).has("offline")} />
    </I18nProvider>
  </StrictMode>,
)
