// Family dates are often partial: a grandparent's birth year is known, the
// day isn't. A partial date is stored as "YYYY", "YYYY-MM" or "YYYY-MM-DD".

export type PartialDate = { year: number; month?: number; day?: number }

const pattern = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/

export function parsePartialDate(value: string | null | undefined): PartialDate | null {
  if (!value) return null
  const match = pattern.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = match[2] ? Number(match[2]) : undefined
  const day = match[3] ? Number(match[3]) : undefined
  // There is no year 0 (1 BC is followed by AD 1).
  if (year < 1) return null
  if (month !== undefined && (month < 1 || month > 12)) return null
  if (day !== undefined) {
    const daysInMonth = utcDate(year, month!, 0).getUTCDate()
    if (day < 1 || day > daysInMonth) return null
  }
  return { year, month, day }
}

// Date.UTC reads years 0 to 99 as 1900 to 1999, so the year is set apart.
function utcDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(Date.UTC(2000, monthIndex, day))
  date.setUTCFullYear(year, monthIndex, day)
  return date
}

export function isPartialDate(value: string): boolean {
  return parsePartialDate(value) !== null
}

export function formatPartialDate(value: string | null | undefined, locale: string): string | null {
  const date = parsePartialDate(value)
  if (!date) return null
  const utc = utcDate(date.year, (date.month ?? 1) - 1, date.day ?? 1)
  const options: Intl.DateTimeFormatOptions = { year: "numeric", timeZone: "UTC" }
  if (date.month) options.month = "short"
  if (date.day) options.day = "numeric"
  return new Intl.DateTimeFormat(locale, options).format(utc)
}

// Whole years between two partial dates, or null when the years alone can't
// say. With only years known, the answer can be off by one, so it is null
// unless both months are known.
export function yearsBetween(from: string | null | undefined, to: string | null | undefined): number | null {
  const a = parsePartialDate(from)
  const b = parsePartialDate(to)
  if (!a || !b || !a.month || !b.month) return null
  let years = b.year - a.year
  if (b.month < a.month || (b.month === a.month && (b.day ?? 1) < (a.day ?? 1))) years--
  return years >= 0 ? years : null
}

// Which of two partial dates comes first, compared only as far as both are
// known: negative when a is earlier, positive when later, 0 when they're the
// same at the same precision. null when either is missing, or when they agree
// as far as one goes but the other says more ("1950" and "1950-06").
export function comparePartialDates(a: string | null | undefined, b: string | null | undefined): number | null {
  const da = parsePartialDate(a)
  const db = parsePartialDate(b)
  if (!da || !db) return null
  if (da.year !== db.year) return da.year - db.year
  if (da.month === undefined || db.month === undefined) return da.month === db.month ? 0 : null
  if (da.month !== db.month) return da.month - db.month
  if (da.day === undefined || db.day === undefined) return da.day === db.day ? 0 : null
  return da.day - db.day
}

export function todayPartial(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

// Back to the stored "YYYY", "YYYY-MM" or "YYYY-MM-DD". A gap in the middle
// ("1950--17") or a missing year stays in the string on purpose, so the form's
// isPartialDate check flags it instead of silently dropping the day.
export function joinPartialDate({ day, month, year }: { day: string; month: string; year: string }): string | null {
  if (!day && !month && !year) return null
  const pad = (part: string) => (part ? part.padStart(2, "0") : "")
  return [year, pad(month), pad(day)].join("-").replace(/-+$/, "")
}

// What's wrong with a joined date, as a message key, or null when it's fine.
export function partialDateProblem(value: string | null): "dateYear" | "dateMonth" | "dateDay" | null {
  if (!value || isPartialDate(value)) return null
  const [year = "", month = "", day = ""] = value.split("-")
  if (!/^\d{4}$/.test(year) || Number(year) < 1) return "dateYear"
  if (day && !month) return "dateMonth"
  return "dateDay"
}
