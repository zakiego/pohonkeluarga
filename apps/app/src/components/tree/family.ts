import { indexFamily, type FamilyIndex, type ParentLink, type Partnership } from "@/lib/family"
import type { PersonView } from "@/lib/person"

export type Family = {
  people: PersonView[]
  links: ParentLink[]
  partnerships: Partnership[]
  index: FamilyIndex
  byId: Map<string, PersonView>
}

export function buildFamily(people: PersonView[], links: ParentLink[], partnerships: Partnership[]): Family {
  return {
    people,
    links,
    partnerships,
    index: indexFamily(links, partnerships),
    byId: new Map(people.map((p) => [p.id, p])),
  }
}
