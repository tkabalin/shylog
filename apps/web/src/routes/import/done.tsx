import { useEffect, useRef } from "react"
import type { ComparedField } from "@shylog/core"
import {
  IconArrowsDiff,
  IconCheck,
  IconDeviceWatch,
  IconFilePlus,
  IconNotebook,
  IconPlayerSkipForward,
  IconPlugConnected,
  IconSwimming,
} from "@tabler/icons-react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { loadPending, useImport } from "@/data/import"
import { useLog } from "@/data/log"
import { computerName, differences } from "@/dive/form/values"
import { useImportCelebration } from "@/import/celebrate"
import { bigButton, Outcomes, type Outcome } from "@/import/parts"
import type { CompareKey } from "@/import/compare"
import { figureCounts } from "@/import/figures"

export const Route = createFileRoute("/import/done")({
  component: DonePage,
})

// A compared field as the figure it belongs to: the two temperatures are
// one.
const fieldKeys: Record<ComparedField, CompareKey> = {
  startTime: "start",
  maxDepth: "maxDepth",
  averageDepth: "averageDepth",
  duration: "duration",
  minTemperature: "water",
  maxTemperature: "water",
  oxygen: "gas",
}

// Done (R2-05, R2-09): the tick, the profiles added, and a centred line per
// outcome with zeros hidden, the figures kept that differ as one more.
function DonePage() {
  const { loaded, lastImport } = useImport()
  const badge = useRef<HTMLSpanElement>(null)
  const celebrating = useImportCelebration(badge)
  const { log } = useLog()

  useEffect(() => {
    // The summary is the server's last import, so a reload shows it too.
    loadPending().catch(() => {})
  }, [])

  if (!loaded || !lastImport) return null
  const name = computerName(lastImport.file?.computerModel ?? null)
  const profiled = lastImport.paired + lastImport.added + lastImport.included
  // As the dive's banner counts them: the server flags any difference, but
  // a hand 16.2 m against the computer's 16.15 reads the same. Dives deleted
  // since, or not synced yet, are left out, newest first as the Log runs.
  const differingIds = new Set<string>(lastImport.differing)
  const kept = (log?.dives ?? []).flatMap((dive) => {
    if (!differingIds.has(dive.id)) return []
    const fields = differences(dive, log?.fieldMeta.get(dive.id))
    return fields.length
      ? [[...new Set(fields.map((field) => fieldKeys[field]))]]
      : []
  })
  // What the review took from the computer, as the server applied it.
  const took = Object.values(lastImport.adopted ?? {}).flatMap((fields) =>
    fields?.length
      ? [[...new Set(fields.map((field) => fieldKeys[field]))]]
      : []
  )
  const added = lastImport.added + lastImport.included
  const items: Outcome[] = [
    {
      key: "paired",
      icon: IconPlugConnected,
      count: lastImport.paired,
      text:
        lastImport.paired === 1
          ? "paired with your dive"
          : "paired with your dives",
    },
    // Included left-out dives come in as new ones, as the review counts
    // them.
    {
      key: "added",
      icon: IconFilePlus,
      count: added,
      text: added === 1 ? "added as a new dive" : "added as new dives",
    },
    {
      key: "left",
      icon: IconSwimming,
      count: lastImport.leftOut,
      text: "left out",
      muted: true,
    },
    {
      key: "already",
      icon: IconPlayerSkipForward,
      count: lastImport.alreadyImported,
      text: "already imported",
      muted: true,
    },
    // Last, as the board has it, what changed before what didn't. Keeping
    // yours was the diver's choice, so it isn't a warning.
    {
      key: "took",
      icon: IconDeviceWatch,
      count: took.length,
      text: `took the ${name}’s figures`,
      sub: figureCounts(took),
    },
    {
      key: "differ",
      icon: IconArrowsDiff,
      count: kept.length,
      text: "kept your figures",
      sub: figureCounts(kept),
    },
  ].filter((item) => item.count > 0)

  return (
    <div className="flex min-h-full flex-col md:mx-auto md:w-full md:max-w-xl">
      <div
        className={cn(
          "flex flex-1 flex-col gap-7 px-4 pb-6",
          kept.length || took.length
            ? "pt-[calc(7.25rem+env(safe-area-inset-top))]"
            : "pt-[calc(8.25rem+env(safe-area-inset-top))]"
        )}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span
            ref={badge}
            aria-hidden
            className={cn(
              "inline-flex size-15 items-center justify-center rounded-full bg-primary/12 text-primary",
              celebrating &&
                "animate-in duration-300 ease-out fade-in-0 zoom-in-90 motion-reduce:zoom-in-100"
            )}
          >
            <IconCheck className="size-7 stroke-[1.9]" />
          </span>
          <h1 className="mt-1 text-2xl leading-[30px] font-semibold tracking-[-0.025em]">
            Import complete
          </h1>
          <p className="text-[15px] leading-normal text-muted-foreground tabular-nums">
            {profiled === 0
              ? "Nothing new came into your log."
              : profiled === 1
                ? `1 dive now has its ${name} profile.`
                : `${profiled} dives now have their ${name} profile.`}
          </p>
        </div>
        <Outcomes items={items} className="mx-auto w-fit max-w-full" />
      </div>
      <div className="flex flex-col gap-2 px-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Button
          className={bigButton}
          nativeButton={false}
          render={<Link to="/" replace />}
        >
          <IconNotebook aria-hidden data-icon="inline-start" />
          View in log
        </Button>
        <Button
          variant="ghost"
          className={cn(bigButton, "text-primary")}
          nativeButton={false}
          render={<Link to="/import" replace />}
        >
          Done
        </Button>
      </div>
    </div>
  )
}
