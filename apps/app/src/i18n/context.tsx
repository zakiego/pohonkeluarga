import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react"
import { defaultLocale, translate, type Locale, type MessageKey, type Params } from "./format"

type I18n = {
  locale: Locale
  t: (key: MessageKey, params?: Params) => string
}

const I18nContext = createContext<I18n>({
  locale: defaultLocale,
  t: (key, params) => translate(defaultLocale, key, params),
})

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = useCallback((key: MessageKey, params?: Params) => translate(locale, key, params), [locale])
  const value = useMemo(() => ({ locale, t }), [locale, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useT(): I18n {
  return useContext(I18nContext)
}
