import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useT } from "@/i18n/context"
import { NicknameInput } from "./nickname-input"
import { lifeDateProblem } from "@/lib/family"
import { isPartialDate, partialDateProblem } from "@/lib/partial-date"
import type { PersonView } from "@/lib/person"
import { PartialDateInput } from "./partial-date-input"

export type PersonFormValues = Omit<PersonView, "id" | "photoKey">

const empty: PersonFormValues = {
  name: "",
  nicknames: [],
  gender: "unknown",
  birthDate: null,
  birthOrder: null,
  birthPlace: null,
  deceased: false,
  deathDate: null,
  deathPlace: null,
  notes: null,
}

export function PersonForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Partial<PersonFormValues>
  submitLabel: string
  onSubmit: (values: PersonFormValues) => Promise<void>
}) {
  const { t } = useT()
  const [values, setValues] = useState<PersonFormValues>({ ...empty, ...initial })
  const [pending, setPending] = useState(false)
  const set = <K extends keyof PersonFormValues>(key: K, value: PersonFormValues[K]) => setValues((v) => ({ ...v, [key]: value }))
  const text = (key: "birthPlace" | "deathPlace" | "notes") => ({
    value: values[key] ?? "",
    onChange: (e: { target: { value: string } }) => set(key, e.target.value || null),
  })
  // Names and places: capitalized words, no autocorrect.
  const words = { autoCapitalize: "words", autoCorrect: "off", spellCheck: false } as const
  // Date errors wait until the field is left or the form is sent, so typing
  // "1" doesn't announce an error before "1950" is finished.
  const [touched, setTouched] = useState({ birth: false, death: false })
  const badBirth = Boolean(values.birthDate && !isPartialDate(values.birthDate))
  const deathFormat = Boolean(values.deceased && values.deathDate && !isPartialDate(values.deathDate))
  // Like the server, only a changed date is checked, so old data that breaks
  // the rule doesn't block an edit to someone's notes.
  const datesChanged = values.birthDate !== (initial?.birthDate ?? null) || values.deathDate !== (initial?.deathDate ?? null)
  const deathOrder =
    values.deceased && datesChanged && !deathFormat && !badBirth ? lifeDateProblem(values.birthDate, values.deathDate) : null
  const badDeath = deathFormat || Boolean(deathOrder)
  const showBirth = badBirth && touched.birth
  const showDeath = badDeath && touched.death

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (event) => {
        event.preventDefault()
        setTouched({ birth: true, death: true })
        // Save is pinned below a scrolling body, so take the user to the
        // date that's wrong instead of failing out of sight.
        if (badBirth || badDeath) {
          document.getElementById(badBirth ? "person-birth" : "person-death")?.focus()
          return
        }
        setPending(true)
        try {
          await onSubmit({ ...values, name: values.name.trim() })
        } finally {
          setPending(false)
        }
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-5 md:px-5">
        <FieldGroup className="gap-5">
          <Field>
            <FieldLabel htmlFor="person-name">{t("person.name")}</FieldLabel>
            <Input
              id="person-name"
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={120}
              autoComplete="off"
              aria-describedby="person-name-hint"
              {...words}
            />
            <FieldDescription id="person-name-hint">{t("person.nameHint")}</FieldDescription>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[3fr_2fr]">
            <Field>
              <FieldLabel htmlFor="person-nickname">{t("person.nicknames")}</FieldLabel>
              <NicknameInput id="person-nickname" value={values.nicknames} onChange={(next) => set("nicknames", next)} />
              <FieldDescription>{t("person.nicknameHint")}</FieldDescription>
            </Field>
            <FieldSet>
              <FieldLegend variant="label">{t("person.gender")}</FieldLegend>
              <ToggleGroup
                variant="outline"
                aria-label={t("person.gender")}
                value={[values.gender]}
                onValueChange={(next: string[]) => set("gender", (next[0] as PersonFormValues["gender"]) ?? "unknown")}
              >
                <ToggleGroupItem value="female">{t("person.female")}</ToggleGroupItem>
                <ToggleGroupItem value="male">{t("person.male")}</ToggleGroupItem>
              </ToggleGroup>
            </FieldSet>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[3fr_2fr]">
            <Field data-invalid={showBirth || undefined} aria-labelledby="person-birth-label">
              <FieldLabel id="person-birth-label" htmlFor="person-birth">
                {t("person.birthDate")}
              </FieldLabel>
              <PartialDateInput
                id="person-birth"
                value={values.birthDate}
                onChange={(next) => set("birthDate", next)}
                onBlur={() => setTouched((v) => ({ ...v, birth: true }))}
                invalid={showBirth}
              describedBy="person-birth-message"
              />
              {showBirth ? (
                <FieldError id="person-birth-message">{t(`person.${partialDateProblem(values.birthDate) ?? "dateDay"}`)}</FieldError>
              ) : (
                <FieldDescription id="person-birth-message">{t("person.dateHint")}</FieldDescription>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="person-birthplace">{t("person.birthPlace")}</FieldLabel>
              <Input id="person-birthplace" maxLength={120} autoComplete="off" {...words} {...text("birthPlace")} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="person-birthorder">{t("person.birthOrder")}</FieldLabel>
            {/* A wrapper, because a field stretches its direct children. */}
            <div>
              <Input
                id="person-birthorder"
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                step={1}
                className="w-24"
                value={values.birthOrder?.toString() ?? ""}
                onChange={(e) => {
                  const order = Number.parseInt(e.target.value, 10)
                  set("birthOrder", order >= 1 && order <= 99 ? order : null)
                }}
                aria-describedby="person-birthorder-hint"
              />
            </div>
            <FieldDescription id="person-birthorder-hint">{t("person.birthOrderHint")}</FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <Switch id="person-deceased" checked={values.deceased} onCheckedChange={(checked: boolean) => set("deceased", checked)} />
            <FieldLabel htmlFor="person-deceased">{t("person.deceased")}</FieldLabel>
          </Field>
          {values.deceased && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[3fr_2fr]">
              <Field data-invalid={showDeath || undefined} aria-labelledby="person-death-label">
                <FieldLabel id="person-death-label" htmlFor="person-death">
                  {t("person.deathDate")}
                </FieldLabel>
                <PartialDateInput
                  id="person-death"
                  value={values.deathDate}
                  onChange={(next) => set("deathDate", next)}
                  onBlur={() => setTouched((v) => ({ ...v, death: true }))}
                  invalid={showDeath}
                describedBy={showDeath ? "person-death-message" : undefined}
                />
                {showDeath && (
                  <FieldError id="person-death-message">
                    {deathOrder ? t(`errors.${deathOrder}`) : t(`person.${partialDateProblem(values.deathDate) ?? "dateDay"}`)}
                  </FieldError>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor="person-deathplace">{t("person.deathPlace")}</FieldLabel>
                <Input id="person-deathplace" maxLength={120} autoComplete="off" {...words} {...text("deathPlace")} />
              </Field>
            </div>
          )}
          <Field>
            <FieldLabel htmlFor="person-notes">{t("person.notes")}</FieldLabel>
            <Textarea id="person-notes" rows={3} maxLength={4000} {...text("notes")} />
          </Field>
        </FieldGroup>
      </div>
      <div className="flex shrink-0 justify-end border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] in-data-keyboard:pb-3 md:px-5">
        <Button type="submit" disabled={pending} className="w-full md:w-auto">
          {pending && <Spinner data-icon="inline-start" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
