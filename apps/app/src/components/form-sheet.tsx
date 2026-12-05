import type { ReactNode } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { useIsNarrow } from "@/hooks/use-is-narrow"

// A form's container: a bottom drawer on a phone, so it rises above the
// keyboard and the save button stays in reach, and a dialog on a wide screen.
// The children fill the rest of the height and handle their own scrolling.
export function FormSheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  children: ReactNode
}) {
  const narrow = useIsNarrow()

  if (narrow) {
    return (
      <Drawer open={open} onOpenChange={(next: boolean) => onOpenChange(next)} showSwipeHandle>
        <DrawerContent initialFocus="content" className="data-[swipe-axis=y]:max-h-[calc(100dvh-2.5rem)]">
          <DrawerHeader className="pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left">
            <DrawerTitle>{title}</DrawerTitle>
          </DrawerHeader>
          {children}
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Dialog open={open} onOpenChange={(next: boolean) => onOpenChange(next)}>
      <DialogContent className="flex max-h-[min(90dvh,48rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="px-5 pt-5 pb-3 pr-12">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
