import { memo, useEffect, useState, type ReactNode } from "react"
import {
  IconAlertTriangle,
  IconArrowsDiff,
  IconChevronRight,
  IconLink,
  IconPlayerSkipForward,
  IconPlugConnected,
  type Icon,
} from "@tabler/icons-react"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"

import {
  currentImport,
  loadPending,
  setOverrides,
  useImport,
} from "@/data/import"
import { pressedButton } from "@/dive/form/rows"
import { clockTime, longDate } from "@/format/dates"
import { depth, minutes } from "@/format/figures"
import { ClockSheet } from "@/import/clock-sheet"
import { figureNames, takes } from "@/import/figures"
import {
  dayAndTime,
  ImportSection,
  ListCard,
  shortLength,
  unsupportedGas,
} from "@/import/parts"
import {
  capital,
  choose,
  firstDayToCheck,
  leftOutLabels,
  type Entry,
} from "@/import/review"
import { siteName, useReviewData } from "@/import/review-sheet"
import { PageBar } from "@/you/bar"
import { listRow, pressable } from "@/you/parts"

export const Route = createFileRoute("/import/review")({
  component: EveryDivePage,
})

interface Strip {
  icon: Icon
  // Orange needs a look; grey is information.
  warn?: boolean
  text: string
}

// Every dive (R2-07): the computer dives by what the import does with
// them, each the dive itself with a grey strip saying what happens to it
// where that isn't plain, opening its own page.
function EveryDivePage() {
  const { loaded, preview } = useImport()
  const data = useReviewData()
  const navigate = useNavigate()
  const [clockOpen, setClockOpen] = useState(false)
  const [clockDate, setClockDate] = useState<string | null>(null)

  useEffect(() => {
    if (!loaded) loadPending().catch(() => {})
  }, [loaded])
  useEffect(() => {
    // Applied or discarded elsewhere, or expired: back to Import.
    if (loaded && !preview) void navigate({ to: "/import", replace: true })
  }, [loaded, preview, navigate])

  if (!data) return null
  const { current, log, name, questions, differ, figures } = data
  const open = new Map(
    questions
      .filter((question) => question.answer === "open")
      .map((question) => [question.ref, question])
  )
  const differOf = new Map(differ.map((item) => [item.diveId, item.rows]))

  return (
    <div className="flex min-h-full flex-col">
      <PageBar back={{ label: "Import", to: "/import" }} title="Every dive" />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))] md:mx-auto md:w-full md:max-w-xl">
        {current.paired.length > 0 && (
          <ImportSection
            title="Add to dives you logged"
            aside={current.paired.length}
          >
            {/* The rows give both figures bare, so say once which is whose. */}
            {current.paired.some(
              ({ diveId }) => differOf.get(diveId)?.length
            ) && (
              <p className="-mt-1 mb-2 px-1 text-[13px] text-muted-foreground">
                Figures read yours / {name}
              </p>
            )}
            <ListCard>
              {current.paired.map(({ entry, parts, diveId }) => {
                const hand = log.dive.get(diveId)
                const strips: Strip[] = []
                for (const row of differOf.get(diveId) ?? [])
                  strips.push(
                    takes(figures, diveId, row.key)
                      ? {
                          icon: IconArrowsDiff,
                          // An arrow only where the value changes.
                          text: `${figureNames[row.key].title} ${row.mine} → ${row.theirs}`,
                        }
                      : {
                          icon: IconArrowsDiff,
                          warn: true,
                          text: `${figureNames[row.key].title} ${row.mine} / ${row.theirs}`,
                        }
                  )
                if (parts.length > 1)
                  strips.push({
                    icon: IconPlugConnected,
                    text:
                      parts.length === 2
                        ? `The ${name} split this dive in two; both parts join it`
                        : `The ${name} split this dive in ${parts.length}; all the parts join it`,
                  })
                if (entry.dive.unsupportedGas)
                  strips.push({
                    icon: IconAlertTriangle,
                    warn: true,
                    text: unsupportedGas,
                  })
                return (
                  <DiveRow
                    key={diveId}
                    computerRef={parts[0].dive.ref}
                    title={siteName(log, diveId)}
                    when={dayAndTime(hand?.startTime ?? entry.dive.startTime)}
                    maxDepth={hand?.maxDepth ?? entry.dive.maxDepth}
                    duration={hand?.duration ?? entry.dive.duration}
                    strips={strips}
                  />
                )
              })}
            </ListCard>
          </ImportSection>
        )}

        {current.newDives.length > 0 && (
          <ImportSection title="New dives" aside={current.newDives.length}>
            <ListCard>
              {current.newDives.map(({ entry, added }) => {
                const { dive } = entry
                const strips: Strip[] = []
                const question = open.get(dive.ref)
                if (question) {
                  const hand = log.dive.get(question.diveId)
                  strips.push({
                    icon: IconLink,
                    warn: true,
                    text: `Same dive as ${siteName(log, question.diveId)}${hand ? ` at ${clockTime(hand.startTime)}` : ""}?`,
                  })
                }
                if (!added)
                  strips.push({
                    icon: IconPlayerSkipForward,
                    text: "Not imported",
                  })
                if (added && dive.unsupportedGas)
                  strips.push({
                    icon: IconAlertTriangle,
                    warn: true,
                    text: unsupportedGas,
                  })
                return (
                  <DiveRow
                    key={dive.ref}
                    computerRef={dive.ref}
                    // A dive the computer names no site for goes by its
                    // day and time, so a long list scans.
                    title={dive.site ?? dayAndTime(dive.startTime)}
                    when={dive.site ? dayAndTime(dive.startTime) : undefined}
                    maxDepth={dive.maxDepth}
                    duration={dive.duration}
                    muted={!added}
                    strips={strips}
                  />
                )
              })}
            </ListCard>
          </ImportSection>
        )}

        {current.leftOut.length > 0 && (
          <ImportSection title="Left out" aside={current.leftOut.length}>
            <ListCard>
              {current.leftOut.map(({ entry, included }) => (
                <LeftOutRow
                  key={entry.dive.ref}
                  entry={entry}
                  included={included}
                />
              ))}
            </ListCard>
          </ImportSection>
        )}

        {/* No day to shift when every dive was imported before. */}
        {data.preview.days.length > 0 && (
          <p className="px-1 text-[13px] leading-normal text-muted-foreground">
            Times off by an hour or more?{" "}
            <button
              type="button"
              onClick={() => {
                setClockDate(firstDayToCheck(data.preview, current))
                setClockOpen(true)
              }}
              className={cn(
                "relative font-medium text-primary after:absolute after:inset-x-0 after:-inset-y-3",
                pressedButton
              )}
            >
              Adjust the {name} clock
            </button>
          </p>
        )}
      </div>
      <ClockSheet
        open={clockOpen}
        onOpenChange={setClockOpen}
        // A day from the start, so the sheet mounts closed and its first
        // open slides in rather than appearing.
        date={clockDate ?? data.preview.days.at(-1)?.date ?? null}
        onDateChange={setClockDate}
        computer={name}
      />
    </div>
  )
}

const DiveRow = memo(function DiveRow({
  computerRef,
  title,
  when,
  maxDepth,
  duration,
  muted,
  strips,
}: {
  computerRef: string
  title: string
  when?: string
  maxDepth: number
  duration: number
  muted?: boolean
  strips: Strip[]
}) {
  return (
    <Link
      to="/import/review/computer/$ref"
      params={{ ref: computerRef }}
      state={{ pushed: true }}
      // A row with only its date on the left reads as roomy at py-3.
      className={cn(
        listRow,
        pressable,
        "flex-col items-stretch gap-0",
        when ? "py-3" : "py-2"
      )}
    >
      <span className="flex items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-base font-medium tracking-[-0.015em] tabular-nums",
              muted && "text-muted-foreground"
            )}
          >
            {title}
          </span>
          {when && (
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {when}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
          <span
            className={cn(
              "text-[15px] font-medium",
              muted && "text-muted-foreground"
            )}
          >
            {depth(maxDepth)} m
          </span>
          <span className="text-[13px] text-muted-foreground">
            {minutes(duration)} min
          </span>
        </span>
        <IconChevronRight
          aria-hidden
          className="size-4.5 shrink-0 text-muted-foreground/60"
        />
      </span>
      {strips.length > 0 && (
        <span className="mt-1 flex flex-col gap-0.5">
          {strips.map((strip) => (
            <StripLine key={strip.text} strip={strip} />
          ))}
        </span>
      )}
    </Link>
  )
})

function StripLine({ strip }: { strip: Strip }): ReactNode {
  const StripIcon = strip.icon
  return (
    <span className="flex items-start gap-1.5 text-[13px] leading-[1.35] text-pretty text-muted-foreground tabular-nums">
      <StripIcon
        aria-hidden
        className={cn(
          "mt-px size-3.5 shrink-0",
          strip.warn ? "text-warn" : "text-muted-foreground"
        )}
      />
      {strip.text}
    </span>
  )
}

// Includes or leaves out a left-out dive against the choices as they
// stand, so the rows' handler never changes.
function toggle(ref: string, included: boolean) {
  const { preview, overrides } = currentImport()
  if (preview)
    setOverrides(
      choose(preview, overrides, ref, { kind: included ? "skip" : "add" })
    )
}

const LeftOutRow = memo(function LeftOutRow({
  entry,
  included,
}: {
  entry: Entry
  included: boolean
}) {
  const { dive, reason } = entry
  const time = clockTime(dive.startTime)
  return (
    // The row opens the dive's page, where it can also pair with a dive
    // you logged; the Include pill beside the link answers on its own.
    <div className="relative flex min-h-14 items-center gap-3 pr-3 tabular-nums transition-colors duration-150 select-none [-webkit-touch-callout:none] hover:bg-muted/60 has-data-press:bg-muted has-data-press:duration-0">
      <Link
        to="/import/review/computer/$ref"
        params={{ ref: dive.ref }}
        state={{ pushed: true }}
        className={cn(
          "flex min-w-0 flex-1 flex-col justify-center gap-0.5 self-stretch py-2 pl-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
          !included && "text-muted-foreground"
        )}
      >
        <span className="truncate text-base font-medium tracking-[-0.015em]">
          {capital(leftOutLabels[reason!])}
        </span>
        <span className="truncate text-[13px] text-muted-foreground">
          {dayAndTime(dive.startTime)} · {depth(dive.maxDepth)} m ·{" "}
          {reason === "earlier"
            ? `${minutes(dive.duration)} min`
            : shortLength(dive.duration)}
        </span>
      </Link>
      <button
        type="button"
        aria-pressed={included}
        aria-label={`Include the ${reason === "freedive" ? "freedive" : "dive"} at ${time} on ${longDate(dive.day)}`}
        onClick={() => toggle(dive.ref, included)}
        className={cn(
          "relative h-7.5 min-w-20 shrink-0 rounded-full px-3 text-[13px] font-medium transition-[color,background-color,opacity] duration-150 after:absolute after:inset-x-0 after:-inset-y-2 active:opacity-70 active:duration-0",
          included ? "bg-primary/12 text-primary" : "bg-muted text-foreground"
        )}
      >
        {included ? "Included" : "Include"}
      </button>
    </div>
  )
})
