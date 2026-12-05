import type { Dive } from "@/data/db"
import { isUnknown } from "@/data/entities"
import type { LogView } from "@/data/log"
import type { Unfinished } from "@/data/unfinished"
import type { FormValues } from "@/dive/form/values"

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// Fields that go over together: the gas is its switch and box, visibility
// its kind and metres, and a training dive its agency and course.
const groups: (keyof FormValues)[][] = [
  ["time"],
  ["siteId"],
  ["duration"],
  ["maxDepth"],
  ["averageDepth"],
  ["surfaceInterval"],
  ["weight"],
  ["diveType", "trainingAgency", "trainingCourse"],
  ["tripId"],
  ["cylinderMaterial"],
  ["cylinderVolume"],
  ["nitrox", "oxygen"],
  ["startPressure"],
  ["endPressure"],
  ["weather"],
  ["surface"],
  ["visibility", "visibilityMetres"],
  ["minTemperature"],
  ["maxTemperature"],
  ["entry"],
  ["current"],
  ["surge"],
  ["workload"],
  ["thermalComfort"],
  ["diveCentreId"],
  ["ignored"],
]

// Text the dive holds already as paragraphs of its own isn't added again, as
// when a draft added once outlives its removal. A paragraph, so "Seal" still
// goes after "Seals on the reef".
const joined = (dive: string, typed: string) =>
  !dive.trim()
    ? typed
    : !typed.trim() ||
        `\n\n${dive.trim()}\n\n`.includes(`\n\n${typed.trim()}\n\n`)
      ? dive
      : `${dive}\n\n${typed}`

// A dive's form with a draft laid over it: what was typed wins, as hand
// values do, but not the draft's defaults or date. People, tags and notes
// are added to the dive's, as Merge with next dive joins them.
export function overDive(dive: FormValues, draft: Unfinished): FormValues {
  const { values, blank } = draft
  const next = { ...dive }
  for (const group of groups) {
    if (group.every((name) => same(values[name], blank[name]))) continue
    for (const name of group) Object.assign(next, { [name]: values[name] })
  }
  // Nitrox noted without its mix leaves the mix to the computer.
  if (next.nitrox && !values.oxygen.trim()) next.oxygen = dive.oxygen
  const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])]
  next.tags = union(dive.tags, values.tags)
  // Someone the draft names keeps the draft's role.
  next.buddies = union(dive.buddies, values.buddies).filter(
    (id) => !values.diveProfessionals.includes(id)
  )
  next.diveProfessionals = union(
    dive.diveProfessionals,
    values.diveProfessionals
  ).filter((id) => !values.buddies.includes(id))
  for (const name of ["notableAnimals", "gearDetails", "notes"] as const) {
    next[name] = joined(dive[name], values[name])
  }
  next.created = values.created
  return next
}

// The dives on the draft's date, earliest first, any of which it can be
// added to.
export function dayDives(draft: Unfinished, log: LogView) {
  return log.dives
    .filter(
      (dive) => !dive.draft && dive.startTime.slice(0, 10) === draft.values.date
    )
    .reverse()
}

const minutesOf = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

// The day's dives an import brought in, with a profile and still at the
// Unknown site. A dive logged by hand that day is a different dive.
export const importedDives = (draft: Unfinished, log: LogView) =>
  dayDives(draft, log).filter(
    (dive) => dive.sparkline && isUnknown(log, dive.siteId)
  )

// The dive the draft was most likely written for: one an import brought in
// that day. Its start time picks between several; without one the diver
// chooses among them.
export function suggestedDive(
  draft: Unfinished,
  log: LogView
): Dive | "choose" | null {
  const fresh = importedDives(draft, log)
  if (fresh.length <= 1) return fresh[0] ?? null
  const time = draft.values.time
  if (!time) return "choose"
  const away = (dive: Dive) =>
    Math.abs(minutesOf(dive.startTime.slice(11, 16)) - minutesOf(time))
  return fresh.reduce((best, dive) => (away(dive) < away(best) ? dive : best))
}
