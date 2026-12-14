import { useEffect, useId, useState } from "react"
import type { CompareKey } from "@/import/compare"
import { IconChevronRight } from "@tabler/icons-react"
import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"

import { loadPending, setFigures, useImport } from "@/data/import"
import type { LogView } from "@/data/log"
import { pressedButton, Reveal, Segmented } from "@/dive/form/rows"
import {
  byFigure,
  figureNames,
  setAll,
  setOne,
  sideOf,
  takes,
  type Figures,
} from "@/import/figures"
import { DoneFrame, useLeave } from "@/import/pairing"
import { clockTime } from "@/format/dates"
import { ListCard, shortDay } from "@/import/parts"
import { capital } from "@/import/review"
import { siteName, useReviewData } from "@/import/review-sheet"

export const Route = createFileRoute("/import/review_/figures")({
  component: FiguresPage,
})

// Figures that differ (R2-06b, 6c): a card per figure that differs on any
// paired dive, its Yours | computer control setting it on every dive, and
// under Each dive a row per dive whose two values pick it there alone.
function FiguresPage() {
  const { loaded, preview } = useImport()
  const data = useReviewData()
  const leave = useLeave("/import")

  useEffect(() => {
    if (!loaded) loadPending().catch(() => {})
  }, [loaded])
  useEffect(() => {
    // Nothing differs any more, or the import went.
    if (loaded && (!preview || (data && !data.differ.length))) leave()
  }, [loaded, preview, data, leave])

  if (!data) return null
  const { differ, figures, log, name } = data
  // Two dives at one site on one day read apart by their times, on every
  // card, as a dive can differ on one figure and its neighbour on another.
  const days = differ.map(({ diveId }) => sameDay(log, diveId))
  const timed = new Set(
    differ
      .filter((_, at) => days.indexOf(days[at]) !== days.lastIndexOf(days[at]))
      .map(({ diveId }) => diveId)
  )

  return (
    <DoneFrame
      back={{ label: "Import", to: "/import" }}
      title="Figures that differ"
    >
      {byFigure(differ).map((card) => (
        <FigureCard
          key={card.key}
          figureKey={card.key}
          dives={card.dives}
          figures={figures}
          log={log}
          name={name}
          timed={timed}
        />
      ))}
    </DoneFrame>
  )
}

const sameDay = (log: LogView, diveId: string) =>
  `${siteName(log, diveId)} ${log.dive.get(diveId)?.startTime.slice(0, 10)}`

function FigureCard({
  figureKey,
  dives,
  figures,
  log,
  name,
  timed,
}: {
  figureKey: CompareKey
  dives: ReturnType<typeof byFigure>[number]["dives"]
  figures: Figures
  log: LogView
  name: string
  timed: ReadonlySet<string>
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const cells = dives.map(({ diveId }) => ({ diveId, key: figureKey }))
  const side = sideOf(figures, cells)
  const taken = cells.filter(({ diveId }) =>
    takes(figures, diveId, figureKey)
  ).length
  const rows = dives.map(({ diveId, row }) => {
    const hand = log.dive.get(diveId)
    const twice = timed.has(diveId)
    const take = takes(figures, diveId, figureKey)
    const value = (mine: boolean) => (
      <button
        type="button"
        aria-pressed={take !== mine}
        aria-label={`${mine ? "Yours" : capital(name)}, ${mine ? row.mine : row.theirs}`}
        onClick={() => setFigures(setOne(figures, diveId, [figureKey], !mine))}
        className={cn(
          "h-11 rounded-lg text-[15px] tabular-nums transition-[color,background-color,opacity] duration-150 active:opacity-60 active:duration-0",
          take !== mine
            ? "bg-primary/12 font-semibold text-primary"
            : "text-muted-foreground"
        )}
      >
        {mine ? row.mine : row.theirs}
      </button>
    )
    return (
      <div key={diveId} className="flex min-h-11 items-center gap-3 pr-3 pl-4">
        {/* The day under the site, as list rows have it, so a long site
            name never pushes it out of the row. */}
        <span className="flex min-w-0 flex-1 flex-col py-1.5">
          <span className="truncate text-[15px]">{siteName(log, diveId)}</span>
          {hand && (
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {twice
                ? `${shortDay(hand.startTime)} · ${clockTime(hand.startTime)}`
                : shortDay(hand.startTime)}
            </span>
          )}
        </span>
        <span className="grid w-43 shrink-0 grid-cols-2 gap-1">
          {value(true)}
          {value(false)}
        </span>
      </div>
    )
  })

  return (
    <section aria-labelledby={id}>
      <ListCard>
        <div className="flex min-h-14.5 items-center gap-3 py-2 pr-3 pl-4">
          <span className="flex min-w-0 flex-1 flex-col">
            <h2 id={id} className="text-base font-semibold tracking-[-0.01em]">
              {figureNames[figureKey].title}
            </h2>
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {side == null
                ? `${taken} of ${dives.length} from the ${name}`
                : `${dives.length} ${dives.length === 1 ? "dive" : "dives"}`}
            </span>
          </span>
          <Segmented
            labelledBy={id}
            value={side}
            onChange={(next) =>
              // Tapping the side already chosen still answers it.
              setFigures(
                next
                  ? setAll(figures, [figureKey], next === "computer")
                  : figures
              )
            }
            options={[
              { value: "yours", label: "Yours" },
              { value: "computer", label: capital(name) },
            ]}
            className="w-43 shrink-0"
          />
        </div>
        {/* A figure that differs on one dive shows its row at once. */}
        {dives.length === 1 ? (
          rows
        ) : (
          <>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className={cn(
                "flex min-h-11 w-full items-center gap-1 px-4 text-sm font-medium text-primary desk:min-h-10",
                pressedButton
              )}
            >
              <IconChevronRight
                aria-hidden
                className={cn(
                  "size-4 transition-transform duration-200 ease-out",
                  open && "rotate-90"
                )}
              />
              Each dive
            </button>
            {open && <Reveal className="divide-y">{rows}</Reveal>}
          </>
        )}
      </ListCard>
    </section>
  )
}
