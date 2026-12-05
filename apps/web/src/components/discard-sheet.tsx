import type { ReactNode } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { useDesk } from "@/hooks/use-desk"

// Asked before edits that aren't saved are thrown away: on a desktop as
// shadcn's alert dialogs ask, on a phone as an action sheet clear of the
// home indicator. Dismissing it keeps editing. Not destructive, it asks
// before a choice that keeps them, such as saving a dive as a draft. `also`
// is a second way on, such as Save draft beside Discard, as iOS Mail asks.
export function DiscardSheet({
  open,
  title = "Discard changes?",
  note,
  cta = "Discard changes",
  destructive = true,
  disabled = false,
  also,
  className,
  onKeep,
  onDiscard,
}: {
  open: boolean
  title?: string
  note: ReactNode
  cta?: string
  destructive?: boolean
  // The main action needs what isn't there, such as the server.
  disabled?: boolean
  also?: { label: string; onClick: () => void }
  // The desktop dialog's placement, such as centred over the card viewer.
  className?: string
  onKeep: () => void
  onDiscard: () => void
}) {
  const desk = useDesk()
  return (
    <Drawer open={open} onOpenChange={(next) => !next && onKeep()}>
      {desk ? (
        <DrawerContent className={className}>
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{note}</DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <Button variant="outline" onClick={onKeep}>
              Keep editing
            </Button>
            {also && (
              <Button variant="outline" onClick={also.onClick}>
                {also.label}
              </Button>
            )}
            <Button
              variant={destructive ? "destructive" : "default"}
              disabled={disabled}
              onClick={onDiscard}
            >
              {cta}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      ) : (
        <DrawerContent>
          {/* Discard's button says what it asks; a question that keeps
              the edits needs saying, as an iOS action sheet's title. */}
          <div className="flex flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex flex-col gap-0.5 pb-1 text-center text-[13px] text-muted-foreground">
              <DrawerTitle
                className={cn(
                  destructive
                    ? "sr-only"
                    : "text-[13px] font-semibold text-muted-foreground"
                )}
              >
                {title}
              </DrawerTitle>
              <p>{note}</p>
            </div>
            <Button
              variant="outline"
              className={cn(
                "h-12 rounded-[14px] text-base font-semibold",
                destructive ? "text-destructive" : "text-primary"
              )}
              disabled={disabled}
              onClick={onDiscard}
            >
              {cta}
            </Button>
            {also && (
              <Button
                variant="outline"
                className={cn(
                  "h-12 rounded-[14px] text-base font-semibold",
                  destructive && "text-primary"
                )}
                onClick={also.onClick}
              >
                {also.label}
              </Button>
            )}
            <Button
              variant="outline"
              className="h-12 rounded-[14px] text-base font-semibold"
              onClick={onKeep}
            >
              Keep editing
            </Button>
          </div>
        </DrawerContent>
      )}
    </Drawer>
  )
}
