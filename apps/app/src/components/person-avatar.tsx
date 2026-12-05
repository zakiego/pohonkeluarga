import type * as React from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { displayName, initials, personHue, type PersonView } from "@/lib/person"
import { cn } from "@/lib/utils"

export function PersonAvatar({ person, className }: { person: Pick<PersonView, "id" | "name" | "nicknames" | "deceased">; className?: string }) {
  const hue = personHue(person.id)
  return (
    <Avatar className={cn("size-9", person.deceased && "grayscale", className)}>
      <AvatarFallback style={{ "--hue": hue } as React.CSSProperties} className="person-tint font-semibold">
        {displayName(person) ? initials(displayName(person)!) : "?"}
      </AvatarFallback>
    </Avatar>
  )
}
