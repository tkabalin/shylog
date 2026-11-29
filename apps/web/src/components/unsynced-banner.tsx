import {
  IconAlertTriangle,
  IconCloudOff,
  IconCloudUpload,
} from "@tabler/icons-react"
import { cn } from "cn"
import { useEffect, useState } from "react"

import type { Dive } from "@/data/db"
import { useSyncStatus, type SyncState } from "@/data/sync-status"

const when: Record<SyncState, string> = {
  synced: "Syncing now",
  syncing: "Syncing now",
  offline: "Syncs when you’re back online",
  unreachable: "Can’t reach the server. Is Tailscale on?",
  fault: "The server ran into a problem. It tries again soon",
  stuck: "The server couldn’t save it. It tries again soon",
  refused: "Syncing now",
  paused: "Waits until Shylog is updated",
}

// Long enough for an upload on Wi-Fi or good data to land unseen, so the
// strip doesn't flash in and fold straight away.
const graceMs = 1000

// Whether a draft's strip shows: at once when it won't upload soon (offline,
// a fault, refused), else only once the upload outlasts the grace period.
// Once shown it stays until the dive uploads, rather than folding and back.
export function useUnsyncedShown(dive: Dive) {
  const { state } = useSyncStatus()
  const waiting = dive.rejected != null || when[state] !== when.syncing
  const [late, setLate] = useState(waiting)
  if (waiting && !late) setLate(true)
  useEffect(() => {
    if (late) return
    const timer = setTimeout(() => setLate(true), graceMs)
    return () => clearTimeout(timer)
  }, [late])
  return !!dive.draft && late
}

// DiveDetailHifi's unsynced strip: a draft is saved on this phone until it
// uploads, and says when that will be. One the server refused gives its
// reason instead, in the warning colour, until an edit sends it again.
export function UnsyncedBanner({ dive }: { dive: Dive }) {
  const { state } = useSyncStatus()
  const refused = dive.rejected != null
  // The upload icon wherever the line says Syncing now, the last frame
  // before it folds away included.
  const Icon = refused
    ? IconAlertTriangle
    : when[state] === when.syncing
      ? IconCloudUpload
      : IconCloudOff
  return (
    <div
      role="status"
      className={cn(
        "flex min-h-13 items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm",
        refused ? "bg-warn/10" : "bg-primary/8"
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          "size-4.5 shrink-0",
          refused ? "text-warn" : "text-primary"
        )}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span>
          {refused ? "The server refused this dive" : "Saved on this device"}
        </span>
        {/* Darker than muted, which falls short of 4.5:1 on the tint. */}
        <span className="text-[13px] [overflow-wrap:anywhere] text-foreground/60">
          {refused ? dive.rejected : when[state]}
        </span>
      </span>
    </div>
  )
}
