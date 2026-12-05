import type * as React from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { initials, isUnnamed, personHue, type PersonView } from "@/lib/person"
import { cn } from "@/lib/utils"

export function PersonAvatar({ person, className }: { person: Pick<PersonView, "id" | "name" | "deceased">; className?: string }) {
  const hue = personHue(person.id)
  return (
    <Avatar className={cn("size-9", person.deceased && "grayscale", className)}>
      <AvatarFallback style={{ "--hue": hue } as React.CSSProperties} className="person-tint font-semibold">
        {isUnnamed(person) ? "?" : initials(person.name)}
      </AvatarFallback>
    </Avatar>
  )
}
