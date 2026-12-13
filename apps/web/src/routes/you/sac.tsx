import { useState, type ReactNode } from "react"
import { waterTypes, type WaterType } from "@shylog/core"
import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"

import { countText } from "@/components/pickers/match"
import { Card } from "@/components/ui/card"
import { Figure, Segmented, fitted } from "@/dive/form/rows"
import { mixName, parsePercent, percentText } from "@/tools/mixes"
import { Controls, FigureInput, ToolHeading } from "@/tools/parts"
import {
  blankSac,
  sacFigures,
  type SacField,
  type SacValues,
} from "@/tools/sac"
import { PageBar } from "@/you/bar"

export const Route = createFileRoute("/you/sac")({
  component: SacPage,
})

const back = { label: "You", to: "/you" } as const

// Two to a row, the mix beside the cylinder, with each unit in words for
// screen readers.
const tiles: Record<
  SacField,
  {
    label: string
    unit: string
    spoken: string
    inputMode: "numeric" | "decimal"
  }
> = {
  cylinderVolume: {
    label: "Cylinder",
    unit: "L",
    spoken: "litres",
    inputMode: "decimal",
  },
  startPressure: {
    label: "Start pressure",
    unit: "bar",
    spoken: "bar",
    inputMode: "numeric",
  },
  endPressure: {
    label: "End pressure",
    unit: "bar",
    spoken: "bar",
    inputMode: "numeric",
  },
  duration: {
    label: "Duration",
    unit: "min",
    spoken: "minutes",
    inputMode: "numeric",
  },
  averageDepth: {
    label: "Average depth",
    unit: "m",
    spoken: "metres",
    inputMode: "decimal",
  },
}

const waterOptions = (Object.keys(waterTypes) as WaterType[]).map((type) => ({
  value: type,
  label: waterTypes[type].label,
}))

// A dive's SAC rate from figures typed in, by the same core functions as
// the dive form's, with nothing saved: leaving clears it.
function SacPage() {
  const [values, setValues] = useState(blankSac)
  // A figure being typed, while which each result keeps its last figure
  // rather than blinking to a dash on a half-typed one (2 of 200 bar).
  const [typing, setTyping] = useState(false)
  // The problems as the last figure was left. Typing adds none, as a
  // half-typed figure sets them off, but one goes once it's put right, and
  // a tap never moves the cards by hiding them.
  const [left, setLeft] = useState<Partial<Record<SacField, string>>>({})
  // The mix as typed, shown until it's left, while the figures use the
  // last mix it made (the 3 of 32 leaves the mix as it was).
  const [mixText, setMixText] = useState<string | null>(null)
  const worked = sacFigures(values)
  const [held, setHeld] = useState(worked)
  const figures = typing
    ? {
        sac: worked.sac ?? held.sac,
        gasUsed: worked.gasUsed ?? held.gasUsed,
        pressureRate: worked.pressureRate ?? held.pressureRate,
      }
    : worked
  if (
    figures.sac !== held.sac ||
    figures.gasUsed !== held.gasUsed ||
    figures.pressureRate !== held.pressureRate
  )
    setHeld({ ...worked, ...figures })
  const done = () => {
    setTyping(false)
    setLeft(worked.errors)
  }

  const set =
    <K extends keyof SacValues>(name: K) =>
    (value: SacValues[K]) =>
      setValues((was) => ({ ...was, [name]: value }))

  const tile = (field: SacField) => {
    const { label, unit, spoken, inputMode } = tiles[field]
    const problem =
      left[field] === worked.errors[field] ? left[field] : undefined
    return (
      <div key={field}>
        <FigureTile
          label={label}
          name={`${label} in ${spoken}`}
          value={values[field]}
          unit={unit}
          inputMode={inputMode}
          onType={set(field)}
          onFocus={() => setTyping(true)}
          onDone={done}
        />
        {problem && (
          <p className="mt-1.5 px-1 text-center text-[13px] text-destructive">
            {problem}
          </p>
        )}
      </div>
    )
  }

  return (
    <div>
      <PageBar back={back} title="SAC calculator" />
      <div className="px-4 pb-10 md:mx-auto md:w-full md:max-w-xl">
        <Controls labelledBy="sac-rate">
          <ToolHeading id="sac-rate">SAC rate</ToolHeading>
          <Card className="gap-0 py-0">
            <p className="@container flex items-baseline justify-center gap-1 px-4 py-3.5">
              {/* The rate fades in as its last input lands, as Best nitrox
                  mix's NDLs do; later keys swap it at once, being read. */}
              <span
                key={figures.sac == null ? "dash" : "rate"}
                // As the cards' figures shrink, as the inputs have no limits.
                style={
                  figures.sac == null
                    ? undefined
                    : { fontSize: fitted(figures.sac.toFixed(1), 44, "4rem") }
                }
                className={cn(
                  "text-[44px] leading-[52px] font-semibold tracking-[-0.03em] tabular-nums",
                  figures.sac == null
                    ? "font-light text-muted-foreground/45"
                    : "animate-appear duration-200 ease-out"
                )}
              >
                {figures.sac?.toFixed(1) ?? "—"}
              </span>
              <span
                className={cn(
                  "text-xl font-medium text-muted-foreground transition-colors duration-200 ease-out",
                  figures.sac == null && "text-muted-foreground/45"
                )}
              >
                L/min
              </span>
            </p>
            <dl className="grid grid-cols-2 border-t px-4 py-2.5 *:not-first:border-l *:not-first:pl-4 *:not-last:pr-3">
              <Figure
                term="Gas used"
                value={
                  figures.gasUsed == null
                    ? undefined
                    : countText(Math.round(figures.gasUsed))
                }
                unit="L"
                faint
                fit
              />
              <Figure
                term="Pressure rate"
                value={figures.pressureRate?.toFixed(2)}
                unit="bar/min"
                faint
                fit
              />
            </dl>
          </Card>
        </Controls>

        {/* Top-aligned, or the mix card would stretch to the cylinder's
            card and its problem line. */}
        <div className="mt-2 grid grid-cols-2 items-start gap-3">
          {tile("cylinderVolume")}
          <FigureTile
            label={
              <>
                Mix{" "}
                <span className="text-muted-foreground/60">
                  · {mixName(values.mix)}
                </span>
              </>
            }
            name="Oxygen percentage"
            value={mixText ?? percentText(values.mix)}
            unit="%"
            inputMode="decimal"
            onType={(text) => {
              setMixText(text)
              const next = parsePercent(text)
              if (next != null) set("mix")(next)
            }}
            onFocus={() => setTyping(true)}
            onDone={() => {
              setMixText(null)
              done()
            }}
          />
          {tile("startPressure")}
          {tile("endPressure")}
          {tile("duration")}
          {tile("averageDepth")}
        </div>

        <span id="sac-water" className="sr-only">
          Water
        </span>
        <Segmented
          labelledBy="sac-water"
          value={values.waterType}
          // Always one or the other, so tapping the chosen one keeps it.
          onChange={(type) => type && set("waterType")(type)}
          options={waterOptions}
          className="mt-3"
        />
      </div>
    </div>
  )
}

// One figure as a card: a tap anywhere on it opens the keypad, and the
// card's edge shows which figure the keypad is filling.
function FigureTile({
  label,
  name,
  value,
  unit,
  inputMode,
  onType,
  onFocus,
  onDone,
}: {
  label: ReactNode
  // For screen readers, with the unit, as "Start pressure in bar".
  name: string
  value: string
  unit: string
  inputMode: "numeric" | "decimal"
  onType: (text: string) => void
  onFocus: () => void
  onDone: () => void
}) {
  return (
    <Card className="cursor-text gap-0 py-0 has-[input:focus]:ring-2 has-[input:focus]:ring-ring">
      <label className="@container flex cursor-text flex-col items-center px-3 pt-2.5 pb-3">
        {/* The words are the card's, not text to copy: a held finger on
            them would start a selection. Not the label, as WebKit can then
            refuse typing into the field. */}
        <span className="text-[13px] font-medium text-muted-foreground select-none">
          {label}
        </span>
        <span className="flex max-w-full items-baseline justify-center gap-1">
          {/* The hidden copy sizes the field to its figure, so the unit
              keeps the same gap; blank, it's a caret's width. */}
          <span
            className={cn(
              "relative min-w-0 px-px text-[32px] leading-10 font-semibold tracking-[-0.02em] whitespace-pre tabular-nums",
              !value && "w-0.5 px-0"
            )}
            style={
              value ? { fontSize: fitted(value, 32, "2.25rem") } : undefined
            }
          >
            <span aria-hidden className="invisible">
              {value || " "}
            </span>
            <FigureInput
              aria-label={name}
              inputMode={inputMode}
              value={value}
              onChange={(event) => onType(event.target.value)}
              onFocus={onFocus}
              onBlur={onDone}
              // Its whole card clear of the pinned result too, label and all,
              // as the keyboard's arrows scroll the next figure in.
              className="absolute inset-0 scroll-mt-[calc(3.25rem+env(safe-area-inset-top)+var(--controls,0px)+2.25rem)] text-center"
            />
          </span>
          <span
            className={cn(
              "shrink-0 text-[15px] font-medium text-muted-foreground select-none",
              !value && "text-muted-foreground/45"
            )}
          >
            {unit}
          </span>
        </span>
      </label>
    </Card>
  )
}
