import { useState, type ComponentProps } from "react"
import {
  IconArrowBarToDownDashed,
  IconClock,
  IconDroplet,
  type Icon,
} from "@tabler/icons-react"
import { waterTypes, type WaterType } from "@shylog/core"
import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"

import { countText } from "@/components/pickers/match"
import { Card } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import {
  ErrorLine,
  Field,
  Figure,
  Label,
  PairInput,
  Reveal,
  Row,
  RowInput,
  Section,
  Segmented,
  Unit,
} from "@/dive/form/rows"
import { Controls, ToolHeading } from "@/tools/parts"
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

const waterOptions = (Object.keys(waterTypes) as WaterType[]).map((value) => ({
  value,
  label: waterTypes[value].label,
}))

// A dive's SAC rate from figures typed in, by the same core functions as
// the dive form's, with nothing saved: leaving clears it.
function SacPage() {
  const [values, setValues] = useState(blankSac)
  // A field's problem shows once it's been left, not while half typed.
  const [left, setLeft] = useState<ReadonlySet<SacField>>(new Set())
  const figures = sacFigures(values)

  const set =
    <K extends keyof SacValues>(name: K) =>
    (value: SacValues[K]) =>
      setValues((was) => ({ ...was, [name]: value }))
  const error = (name: SacField) =>
    left.has(name) ? figures.errors[name] : undefined
  const input = (name: SacField): ComponentProps<"input"> => ({
    id: `sac-${name}`,
    value: values[name],
    onChange: (event) => set(name)(event.target.value),
    onBlur: () => setLeft((was) => new Set(was).add(name)),
    placeholder: "—",
    "aria-invalid": error(name) ? true : undefined,
    "aria-describedby": error(name) ? `sac-error-${name}` : undefined,
  })
  const errorLine = (name: SacField, inBlock = false) => (
    <ErrorLine
      id={`sac-error-${name}`}
      message={error(name)}
      inBlock={inBlock}
    />
  )
  const numberRow = (
    name: SacField,
    label: string,
    unit: string,
    mode: "decimal" | "numeric",
    icon?: Icon
  ) => (
    <Field under={errorLine(name)}>
      <Row>
        <Label icon={icon} htmlFor={`sac-${name}`}>
          {label}
        </Label>
        <RowInput inputMode={mode} {...input(name)} />
        <Unit>{unit}</Unit>
      </Row>
    </Field>
  )

  return (
    <div>
      <PageBar back={back} title="SAC calculator" />
      <div className="px-4 pb-10 md:mx-auto md:w-full md:max-w-xl">
        <Controls labelledBy="sac-rate">
          <ToolHeading id="sac-rate">SAC rate</ToolHeading>
          <Card className="gap-0 py-0">
            <p className="flex items-baseline justify-center gap-1 px-4 py-3.5">
              {/* The rate fades in as its last input lands, as Best nitrox
                  mix's NDLs do; later keys swap it at once, being read. */}
              <span
                key={figures.sac == null ? "dash" : "rate"}
                className={cn(
                  "text-[44px] leading-[52px] font-semibold tracking-[-0.03em] tabular-nums",
                  figures.sac == null
                    ? "text-muted-foreground/45"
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
              />
              <Figure
                term="Pressure rate"
                value={figures.pressureRate?.toFixed(2)}
                unit="bar/min"
                faint
              />
            </dl>
          </Card>
        </Controls>

        <div className="mt-2 flex flex-col gap-6">
          <Section title="Gas">
            {numberRow("cylinderVolume", "Cylinder", "L", "decimal")}
            <div className="flex flex-col gap-1.5 px-4 py-3">
              <div className="flex min-h-8.5 items-center justify-between">
                <Label htmlFor="sac-nitrox">Nitrox</Label>
                <Switch
                  id="sac-nitrox"
                  checked={values.nitrox}
                  onCheckedChange={set("nitrox")}
                />
              </div>
              {values.nitrox && (
                <Reveal>
                  <PairInput
                    label="Oxygen"
                    unit="%"
                    inputMode="decimal"
                    {...input("oxygen")}
                  />
                  {errorLine("oxygen", true)}
                </Reveal>
              )}
            </div>
            <div
              className="flex flex-col gap-2 px-4 py-3"
              role="group"
              aria-labelledby="sac-pressure"
            >
              <Label id="sac-pressure">Pressure</Label>
              <div className="grid grid-cols-2">
                <PairInput
                  label="Start"
                  unit="bar"
                  inputMode="numeric"
                  className="pr-3"
                  {...input("startPressure")}
                />
                <PairInput
                  label="End"
                  unit="bar"
                  inputMode="numeric"
                  className="border-l pl-4"
                  {...input("endPressure")}
                />
              </div>
              {errorLine("startPressure", true)}
              {errorLine("endPressure", true)}
            </div>
          </Section>

          <Section title="Dive">
            {numberRow("duration", "Duration", "min", "numeric", IconClock)}
            {numberRow(
              "averageDepth",
              "Average depth",
              "m",
              "decimal",
              IconArrowBarToDownDashed
            )}
            <Row className="py-1">
              <Label icon={IconDroplet} id="sac-water">
                Water
              </Label>
              <Segmented
                labelledBy="sac-water"
                value={values.waterType}
                // Always one or the other, so tapping the chosen one keeps it.
                onChange={(value) => value && set("waterType")(value)}
                options={waterOptions}
                className="ml-auto w-44"
              />
            </Row>
          </Section>
        </div>
      </div>
    </div>
  )
}
