import { cn } from "@/lib/utils"

// The mark: one person at the top whose line splits into two smooth curves,
// the way the tree canvas draws a family. Drawn, not taken from an icon set.
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn("size-6 text-primary", className)}>
      <path d="M12 7.5C12 13 6 12 6 17.5M12 7.5C12 13 18 12 18 17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="5" r="3" fill="currentColor" />
      <circle cx="6" cy="19" r="2.5" fill="currentColor" fillOpacity="0.55" />
      <circle cx="18" cy="19" r="2.5" fill="currentColor" fillOpacity="0.55" />
    </svg>
  )
}
