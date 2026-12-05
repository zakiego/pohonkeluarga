import { useState } from "react"
import { FormSheet } from "@/components/form-sheet"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useT } from "@/i18n/context"
import { partnershipDateProblem, type ParentLink, type Partnership } from "@/lib/family"
import { isPartialDate, partialDateProblem } from "@/lib/partial-date"
import { PartialDateInput } from "./partial-date-input"

export const parentKinds = ["biological", "adopted", "step"] as const
export type ParentKind = (typeof parentKinds)[number]
export const partnerStatuses = ["married", "divorced", "widowed"] as const
export type PartnerStatus = (typeof partnerStatuses)[number]

export type LinkTarget = { kind: "parent"; link: ParentLink; name: string } | { kind: "partner"; partnership: Partnership; name: string }

export type PartnershipValues = { startDate: string | null; endDate: string | null; endReason: "divorced" | "widowed" | null }

// How a parent is linked (biological, adopted, step), as one row of toggles.
export function ParentKindToggle({ value, onChange }: { value: ParentKind; onChange: (kind: ParentKind) => void }) {
  const { t } = useT()
  return (
    <ToggleGroup
      variant="outline"
      aria-label={t("person.relationKind")}
      value={[value]}
      onValueChange={(next: string[]) => next[0] && onChange(next[0] as ParentKind)}
    >
      {parentKinds.map((kind) => (
        <ToggleGroupItem key={kind} value={kind}>
          {t(`relation.${kind}`)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

// Whether a marriage still holds or how it ended.
export function PartnerStatusToggle({ value, onChange }: { value: PartnerStatus; onChange: (status: PartnerStatus) => void }) {
  const { t } = useT()
  return (
    <ToggleGroup
      variant="outline"
      aria-label={t("relation.status")}
      value={[value]}
      onValueChange={(next: string[]) => next[0] && onChange(next[0] as PartnerStatus)}
    >
      {partnerStatuses.map((status) => (
        <ToggleGroupItem key={status} value={status}>
          {t(`relation.${status}`)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

// Edit one link: a parent link's kind, or a marriage's status and dates.
export function LinkForm({
  target,
  onClose,
  onSaveParent,
  onSavePartner,
}: {
  target: LinkTarget | null
  onClose: () => void
  onSaveParent: (linkId: string, kind: ParentKind) => Promise<void>
  onSavePartner: (partnershipId: string, values: PartnershipValues) => Promise<void>
}) {
  const { t } = useT()
  return (
    <FormSheet
      open={Boolean(target)}
      onOpenChange={(open) => !open && onClose()}
      title={
        <>
          {t("relation.edit")}
          {target && <span className="font-normal text-muted-foreground"> · {target.name}</span>}
        </>
      }
    >
      {target?.kind === "parent" && <ParentLinkBody key={target.link.id} link={target.link} onSave={onSaveParent} />}
      {target?.kind === "partner" && <PartnershipBody key={target.partnership.id} partnership={target.partnership} onSave={onSavePartner} />}
    </FormSheet>
  )
}

function Footer({ pending }: { pending: boolean }) {
  const { t } = useT()
  return (
    <div className="flex shrink-0 justify-end border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] in-data-keyboard:pb-3 md:px-5">
      <Button type="submit" disabled={pending} className="w-full md:w-auto">
        {pending && <Spinner data-icon="inline-start" />}
        {t("common.save")}
      </Button>
    </div>
  )
}

function ParentLinkBody({ link, onSave }: { link: ParentLink; onSave: (linkId: string, kind: ParentKind) => Promise<void> }) {
  const { t } = useT()
  const [kind, setKind] = useState<ParentKind>(link.kind as ParentKind)
  const [pending, setPending] = useState(false)
  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (event) => {
        event.preventDefault()
        setPending(true)
        try {
          await onSave(link.id, kind)
        } finally {
          setPending(false)
        }
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-5 md:px-5">
        <FieldSet>
          <FieldLegend variant="label">{t("person.relationKind")}</FieldLegend>
          <ParentKindToggle value={kind} onChange={setKind} />
        </FieldSet>
      </div>
      <Footer pending={pending} />
    </form>
  )
}

function PartnershipBody({
  partnership,
  onSave,
}: {
  partnership: Partnership
  onSave: (partnershipId: string, values: PartnershipValues) => Promise<void>
}) {
  const { t } = useT()
  const [status, setStatus] = useState<PartnerStatus>((partnership.endReason as PartnerStatus | null) ?? "married")
  const [startDate, setStartDate] = useState(partnership.startDate)
  const [endDate, setEndDate] = useState(partnership.endDate)
  const [touched, setTouched] = useState({ start: false, end: false })
  const [pending, setPending] = useState(false)
  const ended = status !== "married"
  const startProblem = startDate && !isPartialDate(startDate) ? `person.${partialDateProblem(startDate) ?? "dateDay"}` : null
  const endProblem = !ended
    ? null
    : endDate && !isPartialDate(endDate)
      ? `person.${partialDateProblem(endDate) ?? "dateDay"}`
      : partnershipDateProblem(startDate, endDate)
        ? "errors.end_before_start"
        : null
  const showStart = startProblem && touched.start
  const showEnd = endProblem && touched.end

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (event) => {
        event.preventDefault()
        setTouched({ start: true, end: true })
        if (startProblem || endProblem) {
          document.getElementById(startProblem ? "link-start" : "link-end")?.focus()
          return
        }
        setPending(true)
        try {
          await onSave(partnership.id, {
            startDate,
            endDate: ended ? endDate : null,
            endReason: ended ? (status as "divorced" | "widowed") : null,
          })
        } finally {
          setPending(false)
        }
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-5 md:px-5">
        <FieldGroup className="gap-5">
          <FieldSet>
            <FieldLegend variant="label">{t("relation.status")}</FieldLegend>
            <PartnerStatusToggle value={status} onChange={setStatus} />
          </FieldSet>
          <Field data-invalid={showStart || undefined} aria-labelledby="link-start-label">
            <FieldLabel id="link-start-label" htmlFor="link-start">
              {t("relation.startDate")}
            </FieldLabel>
            <PartialDateInput
              id="link-start"
              value={startDate}
              onChange={setStartDate}
              onBlur={() => setTouched((v) => ({ ...v, start: true }))}
              invalid={Boolean(showStart)}
              describedBy={showStart ? "link-start-message" : undefined}
            />
            {showStart && <FieldError id="link-start-message">{t(startProblem as "person.dateDay")}</FieldError>}
          </Field>
          {ended && (
            <Field data-invalid={showEnd || undefined} aria-labelledby="link-end-label">
              <FieldLabel id="link-end-label" htmlFor="link-end">
                {t("relation.until")}
              </FieldLabel>
              <PartialDateInput
                id="link-end"
                value={endDate}
                onChange={setEndDate}
                onBlur={() => setTouched((v) => ({ ...v, end: true }))}
                invalid={Boolean(showEnd)}
                describedBy={showEnd ? "link-end-message" : undefined}
              />
              {showEnd && <FieldError id="link-end-message">{t(endProblem as "person.dateDay")}</FieldError>}
            </Field>
          )}
        </FieldGroup>
      </div>
      <Footer pending={pending} />
    </form>
  )
}
