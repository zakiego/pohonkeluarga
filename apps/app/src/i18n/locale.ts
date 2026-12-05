import { createServerFn } from "@tanstack/react-start"
import { getCookie, getRequestHeader, setCookie } from "@tanstack/react-start/server"
import { z } from "zod"
import { defaultLocale, isLocale, locales, type Locale } from "./format"

const cookieName = "locale"

// The cookie wins, then the browser's first language we have, then Indonesian.
export const getLocale = createServerFn({ method: "GET" }).handler(async (): Promise<Locale> => {
  const saved = getCookie(cookieName)
  if (isLocale(saved)) return saved
  const accepted = (getRequestHeader("accept-language") ?? "")
    .split(",")
    .map((part) => part.split(";")[0]!.trim().slice(0, 2).toLowerCase())
  return accepted.find(isLocale) ?? defaultLocale
})

export const setLocale = createServerFn({ method: "POST" })
  .validator(z.object({ locale: z.enum(locales) }))
  .handler(async ({ data }) => {
    setCookie(cookieName, data.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" })
  })
