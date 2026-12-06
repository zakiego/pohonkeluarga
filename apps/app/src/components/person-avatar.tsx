import type * as React from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { displayName, initials, personHue, type PersonView } from "@/lib/person"
import { cn } from "@/lib/utils"

export function PersonAvatar({ person, className }: { person: Pick<PersonView, "id" | "name" | "nicknames" | "deceased">; className?: string }) {
  const hue = personHue(person.id)
  return (
    // The text size goes on the avatar with its size, and the initials take it
    // from there. The fallback's own text-sm would otherwise win, and two
    // letters at 14px overflow the small avatars in lists.
    <Avatar className={cn("size-9 text-sm", person.deceased && "grayscale", className)}>
      <AvatarFallback style={{ "--hue": hue } as React.CSSProperties} className="person-tint text-[length:inherit] font-semibold">
        {displayName(person) ? initials(displayName(person)!) : "?"}
      </AvatarFallback>
    </Avatar>
  )
}
