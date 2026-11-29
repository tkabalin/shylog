import { useState } from "react"
import { localSeconds, maxJoinGap, type DiveId } from "@shylog/core"

import { OfflineMark } from "@/components/offline-mark"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import type { Dive } from "@/data/db"
import { mergeWithNext, Refused } from "@/data/edits"
import { useConnected } from "@/data/sync-status"
import { clockTime } from "@/format/dates"
import { useDesk } from "@/hooks/use-desk"

// The next synced dive in the log's order (`dives` newest first, as the log
// view holds them), from the same computer, within 30 minutes of this one's
// end. Hand times can overlap the second half; the server checks on its clock.
export function nextToMerge(dive: Dive, dives: readonly Dive[]) {
  if (dive.draft || dive.deletedAt || !dive.sparkline) return null
  const later = dives[dives.findIndex((other) => other.id === dive.id) - 1]
  if (!later || later.draft || !later.sparkline) return null
  if (later.computerModel !== dive.computerModel) return null
  const end = localSeconds(dive.startTime) + dive.duration
  return localSeconds(later.startTime) - end <= maxJoinGap ? later : null
}

const name = (dive: Dive) =>
  dive.number ? `Dive ${dive.number}` : "The next dive"

// Confirms Merge with next dive, in the delete sheet's form. Nothing is
// undone from the app, so it says what goes.
export function MergeSheet({
  open,
  onOpenChange,
  dive,
  next,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  dive: Dive
  next: Dive
}) {
  const desk = useDesk()
  const [busy, setBusy] = useState(false)
  const connected = useConnected()
  const [error, setError] = useState<string>()
  // The server refused these dives, which asking again won't change; only a
  // failure to reach it offers Try again.
  const [refused, setRefused] = useState(false)
  const title = "Merge with the next dive?"
  const body = `${name(next)}, at ${clockTime(next.startTime)}, becomes the rest of this dive. Its profile follows on, the time at the surface left out of the duration, and its notes, buddies and tags are added. ${name(next)} leaves your log.`

  const confirm = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await mergeWithNext(dive.id, next.id as DiveId)
      onOpenChange(false)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      setRefused(
        failure instanceof Refused && !!failure.status && failure.status < 500
      )
    } finally {
      setBusy(false)
    }
  }

  const change = (open: boolean) => {
    if (busy) return
    if (!open) {
      setError(undefined)
      setRefused(false)
    }
    onOpenChange(open)
  }

  // Held offline, as Delete is, with the same mark.
  const errorLine = !connected ? (
    <OfflineMark show className="self-center desk:mt-2 desk:self-start" />
  ) : (
    error && (
      <p
        role="alert"
        className="text-center text-[13px] text-pretty text-destructive desk:mt-2 desk:text-left"
      >
        {error}
      </p>
    )
  )
  const cta = error && !refused ? "Try again" : "Merge dives"

  return (
    <Drawer showSwipeHandle open={open} onOpenChange={change}>
      {desk ? (
        <DrawerContent role="alertdialog">
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{body}</DrawerDescription>
            {errorLine}
          </DrawerHeader>
          <DrawerFooter>
            <Button variant="outline" onClick={() => change(false)}>
              Cancel
            </Button>
            <Button disabled={busy || !connected || refused} onClick={confirm}>
              {cta}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      ) : (
        <DrawerContent role="alertdialog">
          <DrawerHeader className="pb-4">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{body}</DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {errorLine}
            <Button
              className="h-12 rounded-[14px] text-base font-semibold"
              disabled={busy || !connected || refused}
              onClick={confirm}
            >
              {cta}
            </Button>
            <Button
              variant="ghost"
              className="h-12 rounded-[14px] text-base font-semibold text-primary"
              onClick={() => change(false)}
            >
              Cancel
            </Button>
          </div>
        </DrawerContent>
      )}
    </Drawer>
  )
}
