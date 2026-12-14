import { useId, useMemo, useState } from "react"
import type { ComputerDive } from "@shylog/core"
import { IconAlertTriangle, IconCalendarEvent } from "@tabler/icons-react"
import { cn } from "cn"

import { DatePopover } from "@/components/pickers/date-time"
import {
  BarButton,
  FullSheetContent,
  SheetBar,
} from "@/components/pickers/sheet"
import { Button } from "@/components/ui/button"
import { Drawer } from "@/components/ui/drawer"
import { pairable } from "@/data/import"
import type { LogView } from "@/data/log"
import { pressedButton } from "@/dive/form/rows"
import { cardDay, clockTime, longDate } from "@/format/dates"
import { depth, minutes } from "@/format/figures"
import { useDesk } from "@/hooks/use-desk"

import { bigButton, shortDay } from "./parts"
import { siteName } from "./review-sheet"

const dayMs = 24 * 60 * 60 * 1000
const toTime = (day: string) => Date.parse(`${day}T00:00:00Z`)
const addDays = (day: string, days: number) =>
  new Date(toTime(day) + days * dayMs).toISOString().slice(0, 10)
const daysApart = (a: string, b: string) =>
  Math.round((toTime(b) - toTime(a)) / dayMs)

// "the day before", "3 days after".
function relative(day: string, from: string) {
  const apart = daysApart(from, day)
  const size = Math.abs(apart)
  const side = apart < 0 ? "before" : "after"
  return size === 1 ? `the day ${side}` : `${size} days ${side}`
}

// Pair with another day (R2-08b): one day's logged dives at a time, only
// those with no computer dive of their own, picked from a week around the
// computer dive's day or any date. A different day always warns.
export function OtherDaySheet({
  open,
  onOpenChange,
  dive,
  name,
  log,
  taken,
  onPair,
  onClock,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  dive: ComputerDive
  name: string
  log: LogView
  // Logged dives another computer dive in this import pairs with, which
  // picking here would silently unpair.
  taken: ReadonlySet<string>
  onPair: (diveId: string) => void
  onClock: () => void
}) {
  const desk = useDesk()
  const dateId = useId()
  // Logged dives a computer dive can still take, by day, newest first.
  const byDay = useMemo(() => {
    const days = new Map<string, typeof log.dives>()
    for (const hand of log.dives) {
      if (!pairable(hand.id)) continue
      const day = hand.startTime.slice(0, 10)
      days.set(day, [...(days.get(day) ?? []), hand])
    }
    return days
  }, [log])
  const free = (day: string) =>
    (byDay.get(day) ?? []).filter((hand) => !taken.has(hand.id))
  const week = [-3, -2, -1, 0, 1, 2, 3].map((n) => addDays(dive.day, n))
  // The day before the dive, or the nearest in the week with dives.
  const start =
    [-1, 1, -2, 2, -3, 3]
      .map((n) => addDays(dive.day, n))
      .find((day) => free(day).length > 0) ?? addDays(dive.day, -1)
  const [day, setDay] = useState(start)
  const [picked, setPicked] = useState<string | null>(null)
  // Opened again, it starts afresh rather than on the last day looked at.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setDay(start)
      setPicked(null)
    }
  }
  const list = free(day).toSorted((a, b) =>
    b.startTime.localeCompare(a.startTime)
  )
  const choose = (next: string) => {
    if (next === dive.day) return
    setDay(next)
    setPicked(null)
  }
  const pair = () => {
    if (!picked) return
    onPair(picked)
    onOpenChange(false)
  }

  const row = (
    title: string,
    sub: string,
    figures: { maxDepth: number; duration: number },
    on = false
  ) => (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "truncate text-base font-medium tracking-[-0.015em]",
            on && "text-primary"
          )}
        >
          {title}
        </span>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {sub}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
        <span className="text-[15px] font-medium">
          {depth(figures.maxDepth)} m
        </span>
        <span className="text-[13px] text-muted-foreground">
          {minutes(figures.duration)} min
        </span>
      </span>
    </>
  )

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <FullSheetContent>
        <SheetBar
          title="Pair with another day"
          start={
            <BarButton onClick={() => onOpenChange(false)}>Cancel</BarButton>
          }
          end={
            desk ? (
              <BarButton strong disabled={!picked} onClick={pair}>
                Pair
              </BarButton>
            ) : (
              // The native picker, under a calendar button, reaches any date.
              <label
                className={cn(
                  "relative inline-flex size-11 items-center justify-center text-primary",
                  pressedButton
                )}
              >
                <IconCalendarEvent aria-hidden className="size-5.5" />
                <input
                  type="date"
                  aria-label="Another date"
                  value={day}
                  // iOS's Reset empties it, which keeps the day shown.
                  onChange={(event) =>
                    event.target.value && choose(event.target.value)
                  }
                  className="absolute inset-0 text-base opacity-0"
                />
              </label>
            )
          }
        />
        <div className="flex flex-col gap-5 px-4 pt-2 pb-4">
          <section className="flex flex-col">
            <h3 className="mb-2 px-1 text-[13px] font-semibold text-muted-foreground">
              This {name} dive
            </h3>
            <div className="flex min-h-15 items-center gap-3 rounded-xl bg-card px-4 py-2.5 ring-1 ring-foreground/10">
              {row(shortDay(dive.startTime), clockTime(dive.startTime), dive)}
            </div>
          </section>

          {desk && (
            <div className="flex items-center gap-3">
              <span id={dateId} className="text-sm text-muted-foreground">
                Another date
              </span>
              <DatePopover
                id={dateId}
                value={day}
                text={longDate(day)}
                onChange={choose}
              />
            </div>
          )}

          <div
            role="radiogroup"
            aria-label="Day"
            className="grid grid-cols-7 gap-1.5"
          >
            {week.map((date) => {
              const own = date === dive.day
              const on = date === day
              return (
                <button
                  key={date}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`${longDate(date)}${own ? `, this ${name} dive’s day` : ""}`}
                  disabled={own}
                  onClick={() => choose(date)}
                  className={cn(
                    "flex h-15.5 flex-col items-center justify-center gap-0.5 rounded-xl tabular-nums transition-[color,background-color,opacity] duration-150 active:opacity-60 active:duration-0",
                    own
                      ? "text-muted-foreground/60 ring-1 ring-border"
                      : on
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted"
                  )}
                >
                  <span className="text-xs">{cardDay(date).slice(0, 3)}</span>
                  <span className="text-lg leading-6 font-semibold">
                    {Number(date.slice(8, 10))}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "size-1.25 rounded-full",
                      free(date).length > 0 && !own
                        ? on
                          ? "bg-primary-foreground"
                          : "bg-primary"
                        : "bg-transparent"
                    )}
                  />
                </button>
              )
            })}
          </div>

          <section className="flex flex-col">
            <h3 className="mb-2 px-1 text-[13px] font-semibold text-muted-foreground tabular-nums">
              {shortDay(day)} · {relative(day, dive.day)}
            </h3>
            {list.length ? (
              <div
                role="radiogroup"
                aria-label="Your dives that day"
                className="flex flex-col divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
              >
                {list.map((hand) => {
                  const on = picked === hand.id
                  return (
                    <button
                      key={hand.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPicked(hand.id)}
                      className={cn(
                        "flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-muted/60 data-press:bg-muted data-press:duration-0",
                        on && "bg-primary/12 hover:bg-primary/12"
                      )}
                    >
                      {row(
                        siteName(log, hand.id),
                        clockTime(hand.startTime),
                        hand,
                        on
                      )}
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="px-1 text-sm text-muted-foreground">
                No dives you logged that day still need a computer.
              </p>
            )}
          </section>

          {picked && (
            <p className="flex items-start gap-2 px-1 text-[13px] text-warn transition-opacity duration-150 ease-out starting:opacity-0">
              <IconAlertTriangle
                aria-hidden
                className="mt-px size-4 shrink-0"
              />
              <span className="text-pretty">
                A different day, so Shylog can’t check it’s the same dive.
              </span>
            </p>
          )}
        </div>

        <div className="sticky bottom-0 mt-auto flex flex-col gap-3 bg-popover px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <p className="text-center text-[13px] text-muted-foreground">
            Every {name} dive a day out?{" "}
            <button
              type="button"
              onClick={() => {
                onOpenChange(false)
                onClock()
              }}
              className={cn(
                "relative font-medium text-primary after:absolute after:inset-x-0 after:-inset-y-3",
                pressedButton
              )}
            >
              Adjust the {name} clock
            </button>
          </p>
          {!desk && (
            <Button
              className={cn(bigButton, "disabled:opacity-40")}
              disabled={!picked}
              onClick={pair}
            >
              Pair
            </Button>
          )}
        </div>
      </FullSheetContent>
    </Drawer>
  )
}
