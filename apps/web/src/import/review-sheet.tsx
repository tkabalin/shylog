import { useEffect, useId, useMemo, useRef, useState } from "react"
import type { ImportPreview } from "@shylog/core"
import {
  IconAlertTriangle,
  IconArrowsDiff,
  IconChevronRight,
  IconCircleCheck,
  IconClockEdit,
  IconDeviceWatch,
  IconDots,
  IconFilePlus,
  IconLink,
  IconNotebook,
  IconPlayerSkipForward,
  IconPlugConnected,
  IconSwimming,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react"
import { Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  AppliedSome,
  applyReview,
  clearReviewEntering,
  discardPreview,
  reviewEntering,
  setFigures,
  setOverrides,
  setSheet,
  useImport,
} from "@/data/import"
import { useLog, type LogView } from "@/data/log"
import { useConnected } from "@/data/sync-status"
import { OfflineMark } from "@/components/offline-mark"
import { useDesk } from "@/hooks/use-desk"
import { pressedButton, Segmented } from "@/dive/form/rows"
import { computerName } from "@/dive/form/values"
import { clockTime, months } from "@/format/dates"
import { depth, minutes } from "@/format/figures"
import { rootFlag } from "@/lib/root-flag"

import { celebrateImport } from "./celebrate"
import { ClockSheet } from "./clock-sheet"
import { differing, figureCounts, setAll, sideOf, takes } from "./figures"
import { bigButton, Outcomes, shortDay, type Outcome } from "./parts"
import {
  answerOf,
  capital,
  choicesOf,
  choose,
  firstDayToCheck,
  gapText,
  partsOf,
  review,
  sameDives,
  type SameDive,
} from "./review"
import { ConfirmSheet } from "./sheets"

// The review as the sheet, its peek and Every dive read it, worked out
// again only when the choices or the log change.
export function useReviewData() {
  const { preview, overrides, figures } = useImport()
  const { log } = useLog()
  return useMemo(() => {
    if (!preview || !log) return null
    const current = review(preview, overrides, log.dive)
    const choices = choicesOf(preview, overrides)
    const questions = sameDives(preview, log.dive).flatMap((question) => {
      const answer = answerOf(question, overrides, choices)
      // Settled by a pairing made from a dive's page, so no longer asked.
      return answer === "moot" ? [] : [{ ...question, answer }]
    })
    const differ = differing(current.paired, log.dive)
    const open = questions.filter((q) => q.answer === "open").length
    return {
      preview,
      overrides,
      figures,
      log,
      current,
      choices,
      questions,
      differ,
      // Check first's questions still to answer; the figures that differ
      // are one more until the diver makes any choice about them.
      toCheck: open + (differ.length && !figures.answered ? 1 : 0),
      name: computerName(preview.computerModel),
    }
  }, [preview, overrides, figures, log])
}

export type ReviewData = NonNullable<ReturnType<typeof useReviewData>>

export const siteName = (log: LogView, diveId: string) => {
  const dive = log.dive.get(diveId)
  return (dive && log.sites.get(dive.siteId)?.name) ?? "Unknown site"
}

// "5 to 12 Dec", "28 Nov to 3 Dec", with the year when it isn't this one.
export function dayRange(from: string, to: string, now = new Date()) {
  const day = (date: string) => Number(date.slice(8, 10))
  const month = (date: string) => months[Number(date.slice(5, 7)) - 1]
  const year = (date: string) =>
    Number(date.slice(0, 4)) === now.getFullYear() ? "" : ` ${date.slice(0, 4)}`
  if (from === to) return `${day(from)} ${month(from)}${year(from)}`
  const end = `${day(to)} ${month(to)}${year(to)}`
  if (from.slice(0, 7) === to.slice(0, 7)) return `${day(from)} to ${end}`
  if (from.slice(0, 4) === to.slice(0, 4))
    return `${day(from)} ${month(from)} to ${end}`
  return `${day(from)} ${month(from)} ${from.slice(0, 4)} to ${end}`
}

// "From your D4i · 5 to 12 Dec".
export function fromLine(preview: ImportPreview, name: string) {
  const days = preview.days.map((day) => day.date)
  const range = days.length ? ` · ${dayRange(days[0], days.at(-1)!)}` : ""
  return `From your ${name}${range}`
}

const plural = (count: number, one: string, many: string) =>
  count === 1 ? one : many

// What the import will do, a line each, zeros left out (see Review in the
// spec). Dives never going into the log are muted.
export function outcomes(data: ReviewData): Outcome[] {
  const { preview, current, choices } = data
  const { counts } = current
  const items: Outcome[] = []
  if (counts.paired)
    items.push({
      key: "paired",
      icon: IconPlugConnected,
      count: counts.paired,
      text: plural(
        counts.paired,
        "adds to a dive you logged",
        "add to dives you logged"
      ),
    })
  const added = counts.added + counts.included
  if (added)
    items.push({
      key: "added",
      icon: IconFilePlus,
      count: added,
      text: plural(added, "new dive", "new dives"),
    })
  // Dives going in whose gas v1 can't hold, said before anything is
  // imported (see Gases v1 can't hold).
  const air = [...choices].filter(
    ([ref, choice]) =>
      choice.kind !== "skip" &&
      (
        data.preview.pairs.find((pair) => pair.computerDive.ref === ref)
          ?.computerDive ??
        data.preview.newDives.find((dive) => dive.ref === ref) ??
        data.preview.leftOut.find((dive) => dive.ref === ref)
      )?.unsupportedGas
  ).length
  if (air)
    items.push({
      key: "air",
      icon: IconAlertTriangle,
      count: air,
      text: plural(
        air,
        "goes in on air, as its gas isn’t supported",
        "go in on air, as their gas isn’t supported"
      ),
      warn: true,
    })
  const left = current.leftOut.filter((item) => !item.included)
  if (left.length)
    items.push({
      key: "left",
      icon: IconSwimming,
      count: left.length,
      text: left.every((item) => item.entry.reason === "freedive")
        ? plural(left.length, "freedive left out", "freedives left out")
        : "left out",
      muted: true,
    })
  if (counts.skipped)
    items.push({
      key: "skipped",
      icon: IconPlayerSkipForward,
      count: counts.skipped,
      text: "not imported",
      muted: true,
    })
  if (preview.alreadyImported)
    items.push({
      key: "already",
      icon: IconPlayerSkipForward,
      count: preview.alreadyImported,
      text: "already imported",
      muted: true,
    })
  return items
}

const flagBottomBar = rootFlag("data-bottom-bar")
const flagPeek = rootFlag("data-import-peek")
// One stable ref callback, so the root's flags aren't cleared and set
// again on every render, the restyle they exist to avoid.
const flagPeekBar = () => {
  const bar = flagBottomBar()
  const peek = flagPeek()
  return () => {
    bar()
    peek()
  }
}

// The sheet swiped away (R2-10a): a peek above the tab bar, which takes
// its colour, with Review lifting the sheet again. With a mouse, a card
// under the watch.
export function ReviewPeek({
  data,
  inline,
}: {
  data: ReviewData
  inline: boolean
}) {
  const { current, name, toCheck, preview } = data
  const total = current.counts.total
  // Read as the peek mounts: a preview lasts a week, so it can't move
  // into its last day while one shows.
  const [now] = useState(Date.now)
  const lastDay =
    new Date(preview.expiresAt).getTime() - now < 24 * 60 * 60 * 1000
  return (
    <div
      ref={inline ? undefined : flagPeekBar}
      className={cn(
        "flex flex-col bg-popover",
        inline
          ? "rounded-xl px-4 py-3 ring-1 ring-foreground/10"
          : "sticky bottom-0 z-10 rounded-t-2xl px-4 pt-1.5 pb-3.5 shadow-[0_-1px_0_var(--border),0_-8px_24px_rgb(0_0_0/0.08)] md:px-[calc(max(0rem,(100%-36rem)/2)+1rem)]"
      )}
    >
      {!inline && (
        <span
          aria-hidden
          className="mx-auto mb-2 block h-1.25 w-9 rounded-full bg-muted-foreground/30"
        />
      )}
      <div className="flex items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-lg leading-6 font-semibold tracking-[-0.015em] tabular-nums">
            {total
              ? `${total} ${plural(total, "dive", "dives")} ready`
              : "Nothing new to import"}
          </span>
          {/* Wraps rather than truncating: the expiry shows only on its
              last day, and a long watch name would push it off the line. */}
          <span className="text-[13px] text-pretty text-muted-foreground tabular-nums">
            From your {name}
            {toCheck > 0 && (
              <>
                {" · "}
                <span className="text-warn">{toCheck} to check first</span>
              </>
            )}
            {lastDay && " · expires today"}
          </span>
        </span>
        <Button
          className="relative h-10 rounded-xl px-4.5 text-[15px] font-semibold after:absolute after:inset-x-0 after:-inset-y-0.5 desk:h-9 desk:rounded-lg desk:text-sm desk:after:hidden"
          onClick={() => setSheet(true)}
        >
          Review
        </Button>
      </div>
    </div>
  )
}

// The review sheet over Import (R2-04, R2-06): how many dives are ready,
// Check first when something needs a decision, a line per outcome and
// Import. Its menu adjusts the clock or discards the import.
export function ReviewSheet({
  data,
  open,
  onClosed,
}: {
  data: ReviewData
  open: boolean
  // Once a sheet closed for good (discarded) has slid away.
  onClosed?: () => void
}) {
  const { preview, current, log, name, questions, differ, figures } = data
  // Coming back to Import from a page pushed over the sheet mounts it open,
  // which would slide it up again; only a new review or Review slides in.
  const [still, setStill] = useState(() => open && !reviewEntering())
  useEffect(() => clearReviewEntering(), [])
  const navigate = useNavigate()
  const connected = useConnected()
  const titleId = useId()
  const start = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState(false)
  const [clockOpen, setClockOpen] = useState(false)
  const [clockDate, setClockDate] = useState<string | null>(null)
  const [discarding, setDiscarding] = useState(false)
  const [changed, setChanged] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [discardError, setDiscardError] = useState<string>()
  // A chunk failed after others were applied, which Discard doesn't undo.
  const [appliedSome, setAppliedSome] = useState(false)

  const { counts } = current
  const total = counts.total
  const check = questions.length > 0 || differ.length > 0

  const apply = async () => {
    setBusy(true)
    setError(undefined)
    try {
      const outcome = await applyReview()
      if (outcome.status === "applied") {
        celebrateImport()
        await navigate({ to: "/import/done", replace: true })
        return
      }
      setChanged(outcome.diveIds)
    } catch (failure) {
      if (failure instanceof AppliedSome) {
        setAppliedSome(true)
        const { paired, added, included } = failure.applied
        const done = paired + added + included
        setError(
          `${failure.message}. ${done === 1 ? "1 dive was" : `${done} dives were`} imported before it stopped.`
        )
      } else
        setError(failure instanceof Error ? failure.message : String(failure))
    }
    setBusy(false)
  }

  const discard = async () => {
    setBusy(true)
    setDiscardError(undefined)
    try {
      await discardPreview()
      setDiscarding(false)
    } catch (failure) {
      setDiscardError(
        failure instanceof Error ? failure.message : String(failure)
      )
    }
    setBusy(false)
  }

  // A dive the log doesn't hold, not synced yet, has no day to name.
  const changedName = (id: string) => {
    const dive = log.dive.get(id)
    return dive
      ? `${siteName(log, id)} on ${shortDay(dive.startTime)}`
      : "a dive"
  }
  const changedTitle = !changed?.length
    ? "This review changed"
    : changed.length === 1
      ? "1 dive changed since this preview"
      : `${changed.length} dives changed since this preview`
  const changedBody = !changed?.length
    ? "The preview was proposed again since these choices were made. Check it before importing."
    : changed.length === 1
      ? `${capital(changedName(changed[0]))} changed after this preview was made. Check its pairing before importing.`
      : `${capital(
          changed.slice(0, 3).map(changedName).join(", ")
        )}${changed.length > 3 ? ` and ${changed.length - 3} more` : ""} changed after this preview was made. Check their pairings before importing.`

  const cells = differ.flatMap(({ diveId, rows }) =>
    rows.map((row) => ({ diveId, key: row.key }))
  )
  const side = sideOf(figures, cells)
  // Mixed, how many of the figures that differ take the computer's.
  const taken = cells.filter(({ diveId, key }) =>
    takes(figures, diveId, key)
  ).length
  const keys = [
    ...new Set(differ.flatMap(({ rows }) => rows.map((row) => row.key))),
  ]

  const menuRow =
    "flex min-h-11.5 w-full items-center gap-3 px-4 text-left text-[15px] transition-colors duration-150 not-disabled:hover:bg-muted/60 data-press:bg-muted data-press:duration-0 disabled:opacity-50"

  // The clock and confirm sheets stack beside this one, not inside it: a
  // nested drawer resized and dimmed its parent in one frame. A tap in one
  // of them isn't a reason to close this sheet.
  const over = clockOpen || discarding || changed != null
  // On a desktop they are centred dialogs too, so one stands in this
  // dialog's place until it is answered rather than covering half of it.
  const desk = useDesk()
  return (
    <>
      <Drawer
        showSwipeHandle
        open={open && !(desk && over)}
        onOpenChange={(next) => !busy && (next || !over) && setSheet(next)}
        onOpenChangeComplete={(isOpen) => {
          if (isOpen) {
            setStill(false)
            // Review on the peek slid it in: coming back later must not.
            clearReviewEntering()
          } else onClosed?.()
        }}
      >
        {/* Focus on the sheet itself, which names it: a desktop dialog drew a
          focus ring round the menu button as it opened. */}
        <DrawerContent
          ref={start}
          initialFocus={start}
          aria-labelledby={titleId}
          className={cn(
            still && "transition-none",
            // Check first's sheet stands full height, as the board's does.
            check &&
              "h-[calc(100dvh-3.625rem)] max-h-none desk:h-auto desk:max-h-[calc(100dvh-4rem)]"
          )}
        >
          {/* Under a confirm or the clock, dark mode's faint backdrop left
              two sheets of one colour, read as one with two grabbers, so
              this one darkens with it. Fixed, so it covers the whole sheet
              rather than scrolling; opacity, as a filter repaints in Safari. */}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none fixed inset-0 z-20 hidden rounded-t-xl bg-black/50 opacity-0 transition-opacity duration-450 ease-drawer dark:block desk:hidden",
              over && "opacity-100"
            )}
          />
          {/* Rows scrolled up fade under the grabber, as they do into the
              footer. */}
          <div
            aria-hidden
            className="pointer-events-none sticky top-0 z-10 -mb-3 h-3 shrink-0 bg-linear-to-b from-popover to-transparent desk:hidden"
          />
          <div className="flex flex-col gap-5.5 px-4 pt-4.5 pb-4 desk:pb-0">
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {/* The offline mark sits on the title's line, so the line
                    under it doesn't rewrap as the signal comes and goes. */}
                <span className="flex items-center gap-2">
                  <DrawerTitle
                    id={titleId}
                    className="text-[26px] leading-8 font-semibold tracking-[-0.025em] tabular-nums"
                  >
                    {total
                      ? `${total} ${plural(total, "dive", "dives")} ready`
                      : "Nothing new to import"}
                  </DrawerTitle>
                  <OfflineMark show={!connected} />
                </span>
                <DrawerDescription className="text-left text-[15px] text-balance tabular-nums">
                  {fromLine(preview, name)}
                </DrawerDescription>
              </div>
              <Popover open={menu} onOpenChange={setMenu}>
                <PopoverTrigger
                  aria-label="More"
                  className={cn(
                    "-mt-1.5 -mr-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary transition-colors duration-150 desk:size-9",
                    menu && "bg-primary/12",
                    pressedButton
                  )}
                >
                  <IconDots aria-hidden className="size-5.5" />
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-67.5 gap-0 overflow-hidden rounded-xl p-0 py-1"
                >
                  {preview.days.length > 0 && (
                    <button
                      type="button"
                      disabled={!connected}
                      className={menuRow}
                      onClick={() => {
                        setMenu(false)
                        setClockDate(firstDayToCheck(preview, current))
                        setClockOpen(true)
                      }}
                    >
                      <IconClockEdit
                        aria-hidden
                        className="size-5 shrink-0 text-muted-foreground"
                      />
                      Adjust the {name} clock
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!connected}
                    className={cn(menuRow, "text-destructive")}
                    onClick={() => {
                      setMenu(false)
                      setDiscardError(undefined)
                      setDiscarding(true)
                    }}
                  >
                    <IconTrash aria-hidden className="size-5 shrink-0" />
                    Discard import
                  </button>
                </PopoverContent>
              </Popover>
            </div>

            {check && (
              <section className="flex flex-col">
                <h3 className="mb-2 px-1 text-[13px] font-semibold text-muted-foreground">
                  Check first
                </h3>
                <div className="flex flex-col divide-y rounded-[14px] bg-card ring-1 ring-foreground/10">
                  {questions.map((question) => (
                    <SameDiveQuestion
                      key={question.ref}
                      data={data}
                      question={question}
                    />
                  ))}
                  {differ.length > 0 && (
                    <div className="flex flex-col gap-2.5 px-4 pt-3.5 pb-2">
                      <span className="flex flex-col gap-0.5">
                        <span
                          id={`${titleId}-differ`}
                          className="flex items-center gap-2 text-[15px] font-semibold"
                        >
                          <IconArrowsDiff
                            aria-hidden
                            className="size-4.5 shrink-0 text-warn"
                          />
                          {differ.length}{" "}
                          {plural(
                            differ.length,
                            "dive differs",
                            "dives differ"
                          )}{" "}
                          from the {name}
                        </span>
                        <span className="text-[13px] text-pretty text-muted-foreground">
                          {figureCounts(
                            differ.map(({ rows }) => rows.map((row) => row.key))
                          )}
                        </span>
                      </span>
                      <Segmented
                        labelledBy={`${titleId}-differ`}
                        value={side}
                        // Tapping the side already chosen still answers it.
                        onChange={(next) =>
                          setFigures(
                            next
                              ? setAll(figures, keys, next === "computer")
                              : figures
                          )
                        }
                        options={[
                          { value: "yours", label: "Keep yours" },
                          { value: "computer", label: `Use the ${name}’s` },
                        ]}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-x-3">
                        <Link
                          to="/import/review/figures"
                          state={{ pushed: true }}
                          className={cn(
                            "relative inline-flex min-h-10 items-center gap-0.5 text-sm font-medium text-primary after:absolute after:inset-x-0 after:-inset-y-0.5",
                            pressedButton
                          )}
                        >
                          Choose each
                          <IconChevronRight aria-hidden className="size-4" />
                        </Link>
                        {/* Neither side is lit, so say how the figures split. */}
                        {!side && (
                          <span className="text-[13px] text-muted-foreground tabular-nums">
                            {taken} of {cells.length} figures from the {name}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            <Outcomes items={outcomes(data)} />
          </div>

          <DrawerFooter className="sticky bottom-0 gap-1.5 bg-popover pt-2.5 pb-[max(1.875rem,env(safe-area-inset-bottom))] before:pointer-events-none before:absolute before:inset-x-0 before:-top-4 before:h-4 before:bg-linear-to-t before:from-popover before:to-transparent desk:mt-6 desk:flex-wrap desk:bg-popover desk:bg-linear-to-b desk:from-muted/50 desk:to-muted/50 desk:pb-4 desk:before:hidden">
            {error && (
              <p
                role="alert"
                className="text-center text-[13px] text-destructive desk:basis-full desk:text-right"
              >
                {error}
              </p>
            )}
            <Button
              variant="ghost"
              className={cn(
                bigButton,
                "order-last text-[15px] font-medium text-primary desk:order-first"
              )}
              nativeButton={false}
              render={<Link to="/import/review" state={{ pushed: true }} />}
            >
              See every dive
            </Button>
            {/* Importing… is read, so it keeps the button's full contrast. */}
            <Button
              className={cn(bigButton, busy && "disabled:opacity-100")}
              disabled={busy || !connected}
              onClick={() => void apply()}
            >
              {!busy && <IconUpload aria-hidden data-icon="inline-start" />}
              {busy
                ? "Importing…"
                : error
                  ? "Try again"
                  : total
                    ? `Import ${total} ${plural(total, "dive", "dives")}`
                    : "Finish import"}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
      <ClockSheet
        open={clockOpen}
        onOpenChange={setClockOpen}
        date={clockDate ?? preview.days.at(-1)?.date ?? null}
        onDateChange={setClockDate}
        computer={name}
      />
      <ConfirmSheet
        open={discarding}
        onOpenChange={setDiscarding}
        title="Discard this import?"
        body={
          appliedSome
            ? "The dives imported before it stopped stay in your log. You can download or choose the file again later."
            : "Nothing from it has been imported. You can download or choose the file again later."
        }
        confirm="Discard import"
        cancel="Keep reviewing"
        destructive
        busy={busy}
        error={discardError}
        onConfirm={() => void discard()}
        onCancel={() => setDiscarding(false)}
      />
      <ConfirmSheet
        open={changed != null}
        onOpenChange={(next) => !next && setChanged(null)}
        title={changedTitle}
        body={changedBody}
        confirm={changed?.length === 1 ? "Check it" : "Check the review"}
        cancel="Import anyway"
        busy={busy}
        onConfirm={() => {
          const one = changed?.length === 1 ? changed[0] : null
          setChanged(null)
          const ref = one && partsOf(preview, data.overrides, one)[0]
          // Through Every dive, which the dive's page goes back to.
          void navigate({ to: "/import/review", state: { pushed: true } }).then(
            async () => {
              if (ref)
                await navigate({
                  to: "/import/review/computer/$ref",
                  params: { ref },
                  state: { pushed: true },
                })
            }
          )
        }}
        onCancel={() => {
          setChanged(null)
          void apply()
        }}
      />
    </>
  )
}

// One Same dive? question (R2-06): yours and the computer's on a line
// each, with Pair them and Keep apart; answered, a line with Undo.
function SameDiveQuestion({
  data,
  question,
}: {
  data: ReviewData
  question: SameDive & { answer: "open" | "paired" | "apart" }
}) {
  const { preview, overrides, log, name } = data
  const hand = log.dive.get(question.diveId)
  const dive =
    preview.newDives.find((found) => found.ref === question.ref) ?? null
  if (!hand || !dive) return null
  const site = siteName(log, question.diveId)
  const set = (kind: "pair" | "add" | null) => {
    if (!kind) {
      // Only this question's own answer: a pairing made from a dive's page
      // hides the question instead (answerOf's "moot").
      const { [question.ref]: _, ...rest } = overrides
      void _
      setOverrides(rest)
    } else
      setOverrides(
        choose(
          preview,
          overrides,
          question.ref,
          kind === "pair" ? { kind, diveId: question.diveId } : { kind }
        )
      )
  }

  if (question.answer !== "open")
    return (
      <div
        key="answered"
        className="flex items-center gap-3 py-2.5 pr-2 pl-4 transition-opacity duration-150 ease-out starting:opacity-0"
      >
        <IconCircleCheck aria-hidden className="size-5 shrink-0 text-primary" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-semibold">
            {question.answer === "paired"
              ? `Paired with ${site}`
              : "Kept apart"}
          </span>
          <span className="text-[13px] text-muted-foreground tabular-nums">
            {question.answer === "paired"
              ? `The ${name} adds its profile to your dive`
              : `The ${clockTime(dive.startTime)} dive is added as new`}
          </span>
        </span>
        <button
          type="button"
          onClick={() => set(null)}
          className={cn(
            "min-h-11 shrink-0 px-2.5 text-[15px] font-medium text-primary",
            pressedButton
          )}
        >
          Undo
        </button>
      </div>
    )

  return (
    <div
      key="open"
      className="flex flex-col gap-2.5 px-4 pt-3.5 pb-4 transition-opacity duration-150 ease-out starting:opacity-0"
    >
      <span className="flex flex-col gap-0.5">
        <span className="flex items-center gap-2 text-[15px] font-semibold">
          Same dive?
          <IconLink aria-hidden className="size-4.5 shrink-0 text-primary" />
        </span>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {shortDay(hand.startTime)}, {gapText(question.gap)} apart
        </span>
      </span>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground tabular-nums">
        <IconNotebook aria-label="Yours" className="size-3.75" />
        <span className="truncate">
          <b className="font-semibold text-foreground">
            {clockTime(hand.startTime)}
          </b>{" "}
          · {depth(hand.maxDepth)} m · {minutes(hand.duration)} min · {site}
        </span>
        <IconDeviceWatch aria-label={capital(name)} className="size-3.75" />
        <span className="truncate">
          <b className="font-semibold text-foreground">
            {clockTime(dive.startTime)}
          </b>{" "}
          · {depth(dive.maxDepth)} m · {minutes(dive.duration)} min
        </span>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => set("pair")}
          className="relative h-10 flex-1 rounded-[10px] bg-muted text-[15px] font-medium transition-opacity duration-150 after:absolute after:inset-x-0 after:-inset-y-0.5 active:opacity-60 active:duration-0 desk:h-9 desk:after:hidden"
        >
          Pair them
        </button>
        <button
          type="button"
          onClick={() => set("add")}
          className="relative h-10 flex-1 rounded-[10px] bg-muted text-[15px] font-medium transition-opacity duration-150 after:absolute after:inset-x-0 after:-inset-y-0.5 active:opacity-60 active:duration-0 desk:h-9 desk:after:hidden"
        >
          Keep apart
        </button>
      </div>
      {/* Neither button is the default, so say what skipping does. */}
      <span className="text-[13px] text-pretty text-muted-foreground">
        Left unanswered, the {name} dive comes in as a new dive.
      </span>
    </div>
  )
}
