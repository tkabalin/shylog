import { useEffect, useId, useState } from "react"
import { joinGap, type ComputerDive, type DiveId } from "@shylog/core"
import {
  IconCalendar,
  IconCalendarEvent,
  IconChevronRight,
  IconFilePlus,
  IconMapPin,
  IconPlayerSkipForward,
  IconUnlink,
} from "@tabler/icons-react"
import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"

import { Card } from "@/components/ui/card"
import type { Dive } from "@/data/db"
import { loadPending, setFigures, setOverrides, useImport } from "@/data/import"
import { useLog } from "@/data/log"
import { pressedButton, Reveal, Segmented } from "@/dive/form/rows"
import { computerName } from "@/dive/form/values"
import { clockTime } from "@/format/dates"
import { depth, gasDetail, minutes, temperatureRange } from "@/format/figures"
import { ClockSheet } from "@/import/clock-sheet"
import { compareRows, none, takesComputerGas } from "@/import/compare"
import {
  figureNames,
  setOne,
  sideOf,
  takes,
  type Figures,
} from "@/import/figures"
import { OtherDaySheet } from "@/import/other-day-sheet"
import {
  ComputerProfile,
  DoneFrame,
  OptionCard,
  useLeave,
  type PairOption,
} from "@/import/pairing"
import {
  dayAndTime,
  ImportSection,
  shortDay,
  unsupportedGas,
} from "@/import/parts"
import {
  capital,
  choicesOf,
  choose,
  entries,
  gapText,
  handDays,
  joinable,
  joinedEntry,
  pairWarning,
  sameDives,
  partsOf,
  type Choice,
  type Entry,
} from "@/import/review"

export const Route = createFileRoute("/import/review_/computer/$ref")({
  component: ComputerPairing,
})

// One computer dive (R2-08): the logged dive it goes with and whose
// figures it keeps, with Other choices folded away: that day's other
// logged dives, a new dive, not importing it, or a dive on another day.
function ComputerPairing() {
  const { ref } = Route.useParams()
  const { loaded, preview, overrides, figures } = useImport()
  const { log } = useLog()
  const leave = useLeave("/import/review")
  const [otherDay, setOtherDay] = useState(false)
  const [clockOpen, setClockOpen] = useState(false)
  const [others, setOthers] = useState(false)
  // The choices as the screen opened, for Current and what a pick undoes.
  const [initial, setInitial] = useState(() =>
    preview ? choicesOf(preview, overrides) : null
  )
  // Opened by a reload, the preview arrives after the first render.
  if (!initial && preview) setInitial(choicesOf(preview, overrides))

  useEffect(() => {
    if (!loaded) loadPending().catch(() => {})
  }, [loaded])
  const entry = preview && entries(preview).get(ref)
  useEffect(() => {
    if (loaded && !entry) leave()
  }, [loaded, entry, leave])

  if (!preview || !entry || !log) return null
  const { dive } = entry
  const name = computerName(preview.computerModel)
  const choices = choicesOf(preview, overrides)
  const choice = choices.get(ref)!
  const takenByOthers = new Set(
    [...choices].flatMap(([other, found]) =>
      other !== ref && found.kind === "pair" ? [found.diveId as string] : []
    )
  )
  const was = initial?.get(ref)
  const pick = (next: Choice) =>
    setOverrides(choose(preview, overrides, ref, next))
  const siteOf = (hand: Dive) =>
    log.sites.get(hand.siteId)?.name ?? "Unknown site"

  // The computer dives a hand dive had as the screen opened, every part of
  // a dive the watch split.
  const takenFrom = (diveId: string) =>
    [...(initial ?? [])]
      .filter(
        ([other, found]) =>
          other !== ref && found.kind === "pair" && found.diveId === diveId
      )
      .map(([other]) => entries(preview).get(other)!.dive)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  // The other parts of a dive the watch split, when this dive joins them.
  const joinedTo = (diveId: string) =>
    partsOf(preview, overrides, diveId)
      .filter((other) => other !== ref)
      .map((other) => entries(preview).get(other)!.dive)
  // "the 08:12 D4i dive, 8 min apart": time at the surface between them.
  const joinNote = (others: ComputerDive[]) => {
    const parts = [...others, dive].sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    )
    const gaps = parts.slice(1).map((part, i) => joinGap(parts[i], part))
    return `Joined with the ${others
      .map((other) => clockTime(other.startTime))
      .join(" and ")} ${name} ${others.length === 1 ? "dive" : "dives"}, ${gaps
      .map((gap) => gapText(gap))
      .join(" and ")} at the surface between`
  }
  const dives = (found: ComputerDive[]) =>
    `${found.map((other) => clockTime(other.startTime)).join(" and ")} ${name} ${found.length === 1 ? "dive" : "dives"}`
  // A hand dive whose computer dives as the screen opened could be this
  // one's other parts offers both: joined (its own row) or this part alone.
  const options = (hand: Dive, withDay: boolean): PairOption[] => {
    const other = takenFrom(hand.id)
    const diveId = hand.id as DiveId
    const paired = choice.kind === "pair" && choice.diveId === hand.id
    const joined = paired ? joinedTo(hand.id) : []
    const joins = other.length > 0 && joinable([...other, dive])
    const row: PairOption = {
      key: hand.id,
      icon: IconMapPin,
      label: `Pair with ${siteOf(hand)}`,
      // The board's line, with the dive's time, as a day can hold two
      // dives at one site.
      meta: `The ${name} adds its profile to your ${withDay ? `${shortDay(hand.startTime)} ` : ""}${clockTime(hand.startTime)} dive`,
      info: joined.length ? joinNote(joined) : null,
      note:
        joined.length || joins || !other.length
          ? null
          : `Now paired with this dive, so the ${dives(other)} will be left unpaired`,
      current: was?.kind === "pair" && was.diveId === hand.id,
      on: joins ? paired && joined.length > 0 : paired,
      // Joining again brings back the parts it had, which alone unpaired.
      onPick: () =>
        joins
          ? setOverrides({
              ...choose(preview, overrides, ref, { kind: "pair", diveId }),
              ...Object.fromEntries(
                other.map((part) => [part.ref, { kind: "pair", diveId }])
              ),
            })
          : pick({ kind: "pair", diveId }),
    }
    if (!joins) return [row]
    const left = other.some((part) => entries(preview).get(part.ref)!.reason)
    return [
      row,
      {
        key: `${hand.id}-alone`,
        icon: IconUnlink,
        label: "Pair this part alone",
        meta: `The ${dives(other)} ${left ? "won’t be paired" : `${other.length === 1 ? "is" : "are"} added as new`}`,
        on: paired && !joined.length,
        onPick: () =>
          setOverrides(
            choose(preview, overrides, ref, { kind: "pair", diveId }, false)
          ),
      },
    ]
  }
  const sameDay: Dive[] = []
  for (const [diveId, handDay] of handDays(preview)) {
    const hand = log.dive.get(diveId)
    // Deleted since the preview, which apply would refuse to pair.
    if (hand && !hand.deletedAt && handDay === dive.day) sameDay.push(hand)
  }
  sameDay.sort((a, b) => b.startTime.localeCompare(a.startTime))
  const paired = choice.kind === "pair" ? log.dive.get(choice.diveId) : null
  // The dive it goes with first, from another day too.
  if (paired) {
    const at = sameDay.indexOf(paired)
    if (at >= 0) sameDay.splice(at, 1)
    sameDay.unshift(paired)
  }

  const water = temperatureRange(dive.minTemperature, dive.maxTemperature)
  // Compared as the server will join a split dive's parts.
  const parts =
    choice.kind === "pair" ? partsOf(preview, overrides, choice.diveId) : [ref]
  const whole = joinedEntry(parts.map((part) => entries(preview).get(part)!))
  const where = dive.site ?? "Unknown site"
  const otherDayPick = paired && paired.startTime.slice(0, 10) !== dive.day
  // The two dives a Same dive? question asks about: paired, from the sheet
  // or here, they were already shown side by side, so no warning repeats it.
  const asked =
    !!paired &&
    sameDives(preview, log.dive).some(
      (question) => question.ref === ref && question.diveId === paired.id
    )

  return (
    <DoneFrame
      back={{ label: "Every dive", to: "/import/review" }}
      title={`${capital(name)} dive`}
    >
      <Card className="gap-3 px-4 pt-3.5 pb-4">
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-base font-medium tracking-[-0.015em] whitespace-nowrap tabular-nums">
            <IconCalendar
              aria-hidden
              className="size-[1.15em] shrink-0 text-muted-foreground"
            />
            {dayAndTime(dive.startTime)}
          </span>
          <span className="text-[13px] text-muted-foreground tabular-nums">
            {parts.length > 1 &&
              `Part ${parts.indexOf(ref) + 1} of ${parts.length} · `}
            {depth(dive.maxDepth)} m · {minutes(dive.duration)} min
            {water && ` · ${water} °C`}
            {dive.oxygen !== undefined && ` · ${gasDetail(dive.oxygen)}`}
          </span>
          {dive.unsupportedGas && (
            <span className="text-[13px] text-warn">{unsupportedGas}</span>
          )}
        </span>
        <ComputerProfile dive={dive} />
      </Card>

      {paired ? (
        <ImportSection title="Goes with">
          <GoesWith
            hand={paired}
            site={siteOf(paired)}
            whole={whole}
            name={name}
            figures={figures}
            asked={asked}
            joined={
              choice.kind === "pair" && parts.length > 1
                ? joinNote(
                    parts
                      .filter((part) => part !== ref)
                      .map((part) => entries(preview).get(part)!.dive)
                  )
                : null
            }
          />
        </ImportSection>
      ) : (
        <ImportSection title="Not paired">
          <p className="px-1 text-sm leading-normal text-muted-foreground">
            {choice.kind === "add"
              ? `Added as a new dive${dive.site ? ` at ${where}` : ""}, with the ${name}’s figures.`
              : entry.reason
                ? "It stays left out and won’t be offered again."
                : `Not imported. It’s offered again in a later import.`}
          </p>
        </ImportSection>
      )}

      <section className="flex flex-col gap-2">
        <button
          type="button"
          aria-expanded={others}
          onClick={() => setOthers(!others)}
          className={cn(
            "inline-flex min-h-11 items-center gap-1 self-start px-1 text-[15px] font-medium text-primary",
            pressedButton
          )}
        >
          <IconChevronRight
            aria-hidden
            className={cn(
              "size-4.5 transition-transform duration-200 ease-out",
              others && "rotate-90"
            )}
          />
          Other choices
        </button>
        {others && (
          <Reveal className="-m-px p-px">
            <div role="radiogroup" aria-label="Other choices">
              <OptionCard
                options={[
                  ...sameDay.flatMap((hand) =>
                    options(hand, hand === paired && !!otherDayPick)
                  ),
                  {
                    key: "add",
                    icon: IconFilePlus,
                    label: "Add as a new dive",
                    meta: paired
                      ? `${siteOf(paired)} stays as you logged it`
                      : `Uses the ${name}’s time, depth and profile`,
                    current: was?.kind === "add",
                    on: choice.kind === "add",
                    onPick: () => pick({ kind: "add" }),
                  },
                  {
                    key: "skip",
                    icon: IconPlayerSkipForward,
                    label: entry.reason ? "Leave out" : "Don’t import",
                    meta: entry.reason
                      ? {
                          freedive: "It looks like a freedive",
                          short: "It looks like a false start",
                          earlier: "It’s from before your last download",
                        }[entry.reason]
                      : "Offered again in a later import",
                    current: was?.kind === "skip",
                    on: choice.kind === "skip",
                    onPick: () => pick({ kind: "skip" }),
                  },
                ]}
              />
              <button
                type="button"
                onClick={() => setOtherDay(true)}
                className={cn(
                  "mt-2 inline-flex min-h-11 items-center gap-1.5 px-1 text-[15px] font-medium text-primary",
                  pressedButton
                )}
              >
                <IconCalendarEvent aria-hidden className="size-[1.15em]" />
                Pair with a dive on another day
              </button>
            </div>
          </Reveal>
        )}
      </section>

      <OtherDaySheet
        open={otherDay}
        onOpenChange={setOtherDay}
        dive={dive}
        name={name}
        log={log}
        taken={takenByOthers}
        onPair={(diveId) => pick({ kind: "pair", diveId: diveId as DiveId })}
        onClock={() => setClockOpen(true)}
      />
      <ClockSheet
        open={clockOpen}
        onOpenChange={setClockOpen}
        date={dive.day}
        onDateChange={() => {}}
        computer={name}
      />
    </DoneFrame>
  )
}

// What the computer dive goes with, and the two compared (R2-08): the
// column headers are a Yours | computer control setting whose figures this
// dive keeps, over Choose each's.
function GoesWith({
  hand,
  site,
  whole,
  name,
  figures,
  asked,
  joined,
}: {
  hand: Dive
  site: string
  whole: Entry
  name: string
  figures: Figures
  asked: boolean
  joined: string | null
}) {
  const id = useId()
  // The board's four, with average depth and gas only when they differ.
  const rows = compareRows(whole.dive, hand).filter(
    (row) => row.differs || (row.key !== "averageDepth" && row.key !== "gas")
  )
  const differs = rows.filter((row) => row.differs)
  const side = differs.length
    ? sideOf(
        figures,
        differs.map((row) => ({ diveId: hand.id, key: row.key }))
      )
    : "yours"
  const warning = asked ? null : pairWarning(whole, hand)
  const gas = takesComputerGas(whole.dive, hand)
    ? `Its ${gasDetail(whole.dive.oxygen ?? null)} replaces your air.`
    : null
  return (
    <div className="flex flex-col gap-2.5">
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-0.5 px-4 py-3">
          <span className="flex min-w-0 items-center gap-1.5 text-base font-medium tracking-[-0.015em]">
            <IconMapPin
              aria-hidden
              className="size-[1.15em] shrink-0 text-muted-foreground"
            />
            <span className="truncate">{site}</span>
          </span>
          <span className="text-[13px] text-muted-foreground tabular-nums">
            Your dive · {clockTime(hand.startTime)} · {depth(hand.maxDepth)} m ·{" "}
            {minutes(hand.duration)} min
          </span>
          {joined && (
            <span className="text-[13px] text-pretty text-muted-foreground">
              {joined}
            </span>
          )}
        </div>
        <div className="border-t px-4 pt-2 pb-1.5">
          {/* The rows' own columns, so Yours and the watch sit over their
              values. */}
          <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-2 pb-1">
            <span
              id={id}
              className="text-[13px] font-medium text-muted-foreground"
            >
              Keep
            </span>
            {differs.length ? (
              <Segmented
                labelledBy={id}
                value={side}
                // Tapping the side already chosen still answers it.
                onChange={(next) =>
                  setFigures(
                    next
                      ? setOne(
                          figures,
                          hand.id,
                          differs.map((row) => row.key),
                          next === "computer"
                        )
                      : figures
                  )
                }
                options={[
                  { value: "yours", label: "Yours" },
                  { value: "computer", label: capital(name) },
                ]}
                className="col-span-2"
              />
            ) : (
              <span className="col-span-2 grid grid-cols-2 gap-x-2 text-center text-[13px] font-medium text-muted-foreground">
                <span>Yours</span>
                <span>{capital(name)}</span>
              </span>
            )}
          </div>
          {rows.map((row) => {
            // An empty field of yours is filled from the watch whatever
            // the choice, so its value is the one kept.
            const computer = row.differs
              ? takes(figures, hand.id, row.key)
              : (row.mine === none && row.theirs !== none) ||
                side === "computer"
            return (
              <div
                key={row.key}
                className="grid min-h-10 grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-2 text-[15px] whitespace-nowrap tabular-nums"
              >
                <span
                  className={cn(
                    "truncate text-sm",
                    row.differs ? "text-warn" : "text-muted-foreground"
                  )}
                >
                  {figureNames[row.key].title}
                </span>
                {[false, true].map((theirs) => {
                  const kept = theirs === computer
                  return (
                    <span
                      key={String(theirs)}
                      className={cn(
                        "text-center",
                        kept
                          ? row.differs && "font-semibold"
                          : "text-muted-foreground/50"
                      )}
                    >
                      <span className="sr-only">
                        {theirs ? capital(name) : "Yours"}
                        {kept ? ", kept" : ""}:{" "}
                      </span>
                      {theirs ? row.theirs : row.mine}
                    </span>
                  )
                })}
              </div>
            )
          })}
        </div>
      </Card>
      {(warning || gas) && (
        <p
          className={cn(
            "px-1 text-[13px] leading-normal",
            warning ? "text-warn" : "text-muted-foreground"
          )}
        >
          {warning ?? gas}
        </p>
      )}
    </div>
  )
}
