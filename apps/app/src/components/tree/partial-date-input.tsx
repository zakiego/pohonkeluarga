import { useMemo, useState } from "react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { useT } from "@/i18n/context"
import { joinPartialDate } from "@/lib/partial-date"

type Parts = { day: string; month: string; year: string }

function split(value: string | null): Parts {
  const [year = "", month = "", day = ""] = (value ?? "").split("-")
  return { day: day.replace(/^0/, ""), month: month.replace(/^0/, ""), year }
}

const digits = (value: string) => value.replace(/\D/g, "")

// Day, month and year as three fields, so a phone shows a number pad for the
// day and year and a picker for the month, and nobody types dashes. Only the
// year is needed.
export function PartialDateInput({
  id,
  value,
  onChange,
  onBlur,
  invalid,
  describedBy,
}: {
  id: string
  value: string | null
  onChange: (value: string | null) => void
  onBlur?: () => void
  invalid?: boolean
  describedBy?: string
}) {
  const { t, locale } = useT()
  const [parts, setParts] = useState(() => split(value))
  const months = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" })
    return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2000, i, 1))))
  }, [locale])
  const update = (key: keyof Parts, next: string) => {
    const merged = { ...parts, [key]: next }
    setParts(merged)
    onChange(joinPartialDate(merged))
  }
  const blur = (event: React.FocusEvent<HTMLDivElement>) => {
    // Moving between the three fields isn't leaving the date.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onBlur?.()
  }

  return (
    <div className="flex gap-2" onBlur={blur}>
      <Input
        id={id}
        aria-label={t("person.dayLabel")}
        aria-describedby={describedBy}
        placeholder={t("person.day")}
        inputMode="numeric"
        autoComplete="off"
        maxLength={2}
        aria-invalid={invalid || undefined}
        value={parts.day}
        onChange={(e) => update("day", digits(e.target.value))}
        className="w-14 shrink-0"
      />
      <NativeSelect
        aria-label={t("person.month")}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        value={parts.month}
        onChange={(e) => update("month", e.target.value)}
        className={cn("min-w-0 flex-1", !parts.month && "[&_select]:text-muted-foreground")}
      >
        <NativeSelectOption value="">{t("person.month")}</NativeSelectOption>
        {months.map((name, i) => (
          <NativeSelectOption key={name} value={String(i + 1)}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Input
        aria-label={t("person.year")}
        aria-describedby={describedBy}
        placeholder={t("person.year")}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        aria-invalid={invalid || undefined}
        value={parts.year}
        onChange={(e) => update("year", digits(e.target.value))}
        className="w-18 shrink-0"
      />
    </div>
  )
}
