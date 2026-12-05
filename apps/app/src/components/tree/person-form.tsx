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
import { isPartialDate } from "@/lib/partial-date"
import type { PersonView } from "@/lib/person"

export type PersonFormValues = Omit<PersonView, "id" | "photoKey">

const empty: PersonFormValues = {
  name: "",
  nicknames: [],
  gender: "unknown",
  birthDate: null,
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
  const text = (key: "birthDate" | "birthPlace" | "deathDate" | "deathPlace" | "notes") => ({
    value: values[key] ?? "",
    onChange: (e: { target: { value: string } }) => set(key, e.target.value || null),
  })
  // Date errors wait until the field is left or the form is sent, so typing
  // "1" doesn't announce an error before "1950" is finished.
  const [touched, setTouched] = useState({ birth: false, death: false })
  const badBirth = Boolean(values.birthDate && !isPartialDate(values.birthDate))
  const badDeath = Boolean(values.deceased && values.deathDate && !isPartialDate(values.deathDate))
  const showBirth = badBirth && touched.birth
  const showDeath = badDeath && touched.death

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault()
        setTouched({ birth: true, death: true })
        if (!values.name.trim() || badBirth || badDeath) return
        setPending(true)
        try {
          await onSubmit({ ...values, name: values.name.trim() })
        } finally {
          setPending(false)
        }
      }}
    >
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor="person-name">{t("person.name")}</FieldLabel>
          <Input id="person-name" value={values.name} onChange={(e) => set("name", e.target.value)} maxLength={120} required autoFocus />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field data-invalid={showBirth || undefined}>
            <FieldLabel htmlFor="person-birth">{t("person.birthDate")}</FieldLabel>
            <Input
              id="person-birth"
              inputMode="numeric"
              placeholder="1950-08-17"
              aria-invalid={showBirth || undefined}
              onBlur={() => setTouched((v) => ({ ...v, birth: true }))}
              {...text("birthDate")}
            />
            {showBirth ? <FieldError>{t("errors.invalid_date")}</FieldError> : <FieldDescription>{t("person.dateHint")}</FieldDescription>}
          </Field>
          <Field>
            <FieldLabel htmlFor="person-birthplace">{t("person.birthPlace")}</FieldLabel>
            <Input id="person-birthplace" maxLength={120} {...text("birthPlace")} />
          </Field>
        </div>
        <Field orientation="horizontal">
          <Switch id="person-deceased" checked={values.deceased} onCheckedChange={(checked: boolean) => set("deceased", checked)} />
          <FieldLabel htmlFor="person-deceased">{t("person.deceased")}</FieldLabel>
        </Field>
        {values.deceased && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field data-invalid={showDeath || undefined}>
              <FieldLabel htmlFor="person-death">{t("person.deathDate")}</FieldLabel>
              <Input
                id="person-death"
                inputMode="numeric"
                placeholder="2010"
                aria-invalid={showDeath || undefined}
                onBlur={() => setTouched((v) => ({ ...v, death: true }))}
                {...text("deathDate")}
              />
              {showDeath && <FieldError>{t("errors.invalid_date")}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="person-deathplace">{t("person.deathPlace")}</FieldLabel>
              <Input id="person-deathplace" maxLength={120} {...text("deathPlace")} />
            </Field>
          </div>
        )}
        <Field>
          <FieldLabel htmlFor="person-notes">{t("person.notes")}</FieldLabel>
          <Textarea id="person-notes" rows={3} maxLength={4000} {...text("notes")} />
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={pending || !values.name.trim()} className="self-end">
        {pending && <Spinner data-icon="inline-start" />}
        {submitLabel}
      </Button>
    </form>
  )
}
