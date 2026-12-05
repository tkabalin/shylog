import { Fragment, useEffect, useState } from "react"
import { IconArrowBarToDown, IconClock } from "@tabler/icons-react"
import { Link, useNavigate } from "@tanstack/react-router"
import { currents, parseDecimal, parseWhole, surges } from "@shylog/core"
import { cn } from "cn"

import { cardHeight } from "@/components/dive-card"
import type { LogView } from "@/data/log"
import { useConnected } from "@/data/sync-status"
import { clearForm, readForm } from "@/data/autosave"
import { saveUnfinished, type Unfinished } from "@/data/unfinished"
import { useAddToDive } from "@/dive/add-to-dive-sheet"
import type { FormValues } from "@/dive/form/values"
import { dayMonth } from "@/format/dates"
import { depth } from "@/format/figures"

// What a draft holds, for one with no site to tell it by: the first line of
// what was written, or else what it noted of the dive.
function glimpse({ values, blank }: Unfinished, log: LogView) {
  const text = [values.notes, values.notableAnimals, values.gearDetails]
    .map((each) => each.trim().split("\n")[0])
    .find(Boolean)
  if (text) return [text]
  const typed = (name: keyof typeof values) => values[name] !== blank[name]
  const name = (id: string) =>
    log.people.get(id)?.name ??
    values.created.find((made) => made.id === id)?.fields.name
  const start = parseDecimal(values.startPressure)
  const end = parseDecimal(values.endPressure)
  const people = [...values.buddies, ...values.diveProfessionals]
    .map(name)
    .filter(Boolean)
  return [
    typed("startPressure") && start != null
      ? end != null
        ? `${start}–${end} bar`
        : `${start} bar`
      : typed("endPressure") && end != null && `${end} bar left`,
    typed("current") &&
      values.current &&
      `Current ${currents[values.current].label.toLowerCase()}`,
    typed("surge") &&
      values.surge &&
      `Surge ${surges[values.surge].label.toLowerCase()}`,
    parseDecimal(values.visibilityMetres) != null &&
      `Visibility ${parseDecimal(values.visibilityMetres)} m`,
    people.length > 0 && `With ${people.join(", ")}`,
  ].filter((each): each is string => !!each)
}

// The dive card's separator, so drafts and dives space it alike.
const dot = (
  <span aria-hidden className="flex-none px-1.25">
    ·
  </span>
)

// A draft leading the Log: dashed rather than raised, as tall as a dive's
// card, "Draft" where the number would be. Once an import has brought in
// the dive it was likely written for, it offers to add itself to it.
export function UnfinishedCard({
  draft,
  log,
}: {
  draft: Unfinished
  log: LogView
}) {
  const navigate = useNavigate()
  // Adding is an edit to a synced dive, which needs the server.
  const connected = useConnected()
  const add = useAddToDive(draft, log, (dive) => {
    void (async () => {
      // A form left mid-edit on the draft's page goes with it, as Add to a
      // dive from that page takes what the form holds.
      const kept = await readForm<{ values: FormValues; saved: FormValues }>(
        draft.id
      ).catch(() => undefined)
      if (kept && JSON.stringify(kept.saved) === JSON.stringify(draft.values))
        await saveUnfinished(draft.id, kept.values, draft.blank)
      if (kept) await clearForm(draft.id).catch(() => undefined)
      await navigate({
        to: "/dive/$diveId/edit",
        params: { diveId: dive.id },
        search: { draft: draft.id },
        state: { fromLog: true },
      })
    })()
  })
  // The add button fades in when a sync brings the dive in with the Log
  // open, but is simply there when the Log is drawn with it.
  const [live, setLive] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setLive(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  const { values } = draft
  // As typed, so "32,7" or "45 " is shown as a dive's card shows figures.
  const maxDepth = parseDecimal(values.maxDepth)
  const duration = parseWhole(values.duration)
  const peek = glimpse(draft, log)
  const site = values.siteId
    ? (log.sites.get(values.siteId)?.name ??
      values.created.find((made) => made.id === values.siteId)?.fields.name)
    : undefined
  return (
    // A px wider each side and as tall as a dive's card with its ring, which
    // sits outside its box, so the edges line up down the Log.
    <div className="-mx-px flex flex-col rounded-xl border border-dashed border-foreground/25">
      <Link
        to="/dive/draft/$draftId"
        params={{ draftId: draft.id }}
        state={{ fromLog: true }}
        style={{ height: cardHeight }}
        className={cn(
          "grid grid-cols-[minmax(2rem,auto)_minmax(0,1fr)_auto] items-center gap-x-3 rounded-[11px] pr-[17px] pl-[15px] text-sm transition-colors duration-100 outline-none select-none [-webkit-touch-callout:none] hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 data-press:bg-muted data-press:duration-0",
          add.suggested && "rounded-b-none"
        )}
      >
        <span className="text-[13px] font-medium whitespace-nowrap text-muted-foreground">
          Draft
        </span>
        <span className="flex min-w-0 flex-col gap-1.5">
          {site ? (
            <span className="line-clamp-2 text-[17px] leading-[1.2] font-medium tracking-[-0.015em] [overflow-wrap:anywhere]">
              {site}
            </span>
          ) : (
            peek.length > 0 && (
              <span className="flex min-w-0 text-[15px] leading-[1.2] whitespace-nowrap">
                {peek.map((each, i) => (
                  <Fragment key={i}>
                    {i > 0 && dot}
                    <span
                      className={cn(
                        i === peek.length - 1 ? "min-w-0 truncate" : "flex-none"
                      )}
                    >
                      {each}
                    </span>
                  </Fragment>
                ))}
              </span>
            )
          )}
          <span className="flex min-w-0 text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">
            <span className="min-w-0 truncate">
              {dayMonth(`${values.date}T00:00:00`)}
            </span>
            {values.time && (
              <>
                {dot}
                <span className="flex-none">{values.time}</span>
              </>
            )}
          </span>
        </span>
        <span className="flex flex-col items-end gap-1.5 tabular-nums">
          {maxDepth != null && (
            <span className="inline-flex items-center gap-1 text-[15px] font-medium">
              <IconArrowBarToDown
                role="img"
                aria-label="Max depth"
                className="size-3.5 text-muted-foreground"
              />
              {depth(maxDepth)} m
            </span>
          )}
          {duration != null && (
            <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground">
              <IconClock
                role="img"
                aria-label="Duration"
                className="size-3.25"
              />
              {duration} min
            </span>
          )}
        </span>
      </Link>
      {add.suggested && (
        <button
          type="button"
          disabled={!connected}
          onClick={add.quick}
          className={cn(
            "flex min-h-11 items-center justify-center rounded-b-[11px] border-t border-foreground/10 px-4 text-[15px] font-medium text-primary transition-[opacity,color] duration-150 ease-out outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:opacity-50 active:duration-0 enabled:hover:opacity-70 disabled:text-muted-foreground",
            live && "starting:opacity-0"
          )}
        >
          {add.label}
        </button>
      )}
      {add.sheet}
    </div>
  )
}
