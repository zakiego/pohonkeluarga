import { useCallback } from "react"
import { useT } from "@/i18n/context"
import { displayName, type PersonView } from "@/lib/person"

// A person's name for the screen: the full name, else the main nickname, else
// a stand-in for someone whose name isn't known.
export function usePersonName() {
  const { t } = useT()
  return useCallback((person: Pick<PersonView, "name" | "nicknames">) => displayName(person) ?? t("person.unnamed"), [t])
}
