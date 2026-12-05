import { useState } from "react"
import { IconArrowBarToDown } from "@tabler/icons-react"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerActions,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import type { Dive } from "@/data/db"
import type { LogView } from "@/data/log"
import { clockTime, dayMonth } from "@/format/dates"
import type { Unfinished } from "@/data/unfinished"
import { dayDives, importedDives, suggestedDive } from "@/dive/unfinished"
import { depth } from "@/format/figures"

// Adding a draft to a dive, from its card or its form: the dive it was most
// likely written for, or the day's dives to choose from.
export function useAddToDive(
  draft: Unfinished,
  log: LogView,
  onPick: (dive: Dive) => void
) {
  const [open, setOpen] = useState(false)
  // Kept apart from `open`, so the list doesn't change as the sheet closes.
  const [imported, setImported] = useState(false)
  const day = dayDives(draft, log)
  const suggested = suggestedDive(draft, log)
  const one = suggested && suggested !== "choose" ? suggested : null
  const show = (onlyImported: boolean) => {
    setImported(onlyImported)
    setOpen(true)
  }
  return {
    day,
    suggested,
    label: one
      ? `Add to the ${clockTime(one.startTime)} dive`
      : "Add to a dive",
    // The suggestion at once, or the imported dives it was one of.
    quick: () => (one ? onPick(one) : show(true)),
    choose: () => show(false),
    sheet: (
      <AddToDiveSheet
        open={open}
        onOpenChange={setOpen}
        date={draft.values.date}
        dives={imported ? importedDives(draft, log) : day}
        log={log}
        onPick={onPick}
      />
    ),
  }
}

// The dives a draft can be added to, from its day: each with its start time,
// site and depth, which is how a diver tells a day's dives apart. Picking
// one closes it, as the form's option sheets do.
export function AddToDiveSheet({
  open,
  onOpenChange,
  date,
  dives,
  log,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  date: string
  dives: Dive[]
  log: LogView
  onPick: (dive: Dive) => void
}) {
  const title = `Add to a dive on ${dayMonth(`${date}T00:00:00`)}`
  return (
    <Drawer showSwipeHandle open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader className="pb-4">
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <div className="overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))] desk:pb-0">
          {dives.map((dive) => (
            <button
              key={dive.id}
              type="button"
              onClick={() => {
                onOpenChange(false)
                onPick(dive)
              }}
              className="flex min-h-13 w-full items-center gap-3 border-t px-4 py-2 text-left transition-colors duration-150 hover:bg-muted/60 data-press:bg-muted data-press:duration-0"
            >
              <span className="w-11 shrink-0 text-base font-medium tabular-nums">
                {clockTime(dive.startTime)}
              </span>
              <span className="min-w-0 flex-1 truncate text-base text-muted-foreground">
                {log.sites.get(dive.siteId)?.name}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[15px] tabular-nums">
                <IconArrowBarToDown
                  role="img"
                  aria-label="Max depth"
                  className="size-3.5 text-muted-foreground"
                />
                {depth(dive.maxDepth)} m
              </span>
            </button>
          ))}
        </div>
        {/* The desktop dialog's way out; a phone swipes the sheet away. */}
        <DrawerActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </DrawerActions>
      </DrawerContent>
    </Drawer>
  )
}
