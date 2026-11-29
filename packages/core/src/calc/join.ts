import { lrint } from "./round.ts"
import type { Sample } from "./samples.ts"
import { localSeconds } from "./time.ts"

// A dive the watch split in two, the diver having stayed up long enough for it
// to end the dive, is joined back as Subsurface's Merge dives does for one
// computer (interleave_dive_computers in core/dive.cpp). Like its Merge
// selected dives, parts further apart than 30 minutes are separate dives.
export const maxJoinGap = 30 * 60

// The figures a computer dive gives, as the import reads them.
export interface PartFigures {
  duration: number
  maxDepth: number
  averageDepth: number | null
  minTemperature: number | null
  maxTemperature: number | null
}

export interface TimedEvent {
  start: number
  end: number | null
}

export interface ProfilePart<E extends TimedEvent> {
  // Seconds after the first part's start, on the computer's clock.
  offset: number
  samples: readonly Sample[]
  events: readonly E[]
}

// Each part's start in seconds after the first's, from their starts on the
// computer's clock.
export const partOffsets = (starts: readonly string[]) =>
  starts.map((start) => localSeconds(start) - localSeconds(starts[0]))

// A computer dive as the import review has it, on site time. The model is
// absent from previews stored before dives could be joined.
export interface JoinableDive {
  startTime: string
  duration: number
  computerModel?: string | null
}

// Seconds from one part's end to the next one's start, negative when they
// overlap. The duration is time under water, so this is never too short.
export const joinGap = (a: JoinableDive, b: JoinableDive) =>
  localSeconds(b.startTime) - localSeconds(a.startTime) - a.duration

// Whether `b` can follow `a` as the next part of one dive: on the same
// computer, after it, and no more than 30 minutes later.
export function canJoin(a: JoinableDive, b: JoinableDive) {
  const gap = joinGap(a, b)
  return (
    (a.computerModel === undefined ||
      b.computerModel === undefined ||
      a.computerModel === b.computerModel) &&
    gap >= 0 &&
    gap <= maxJoinGap
  )
}

// The duration adds up, leaving out the time at the surface between parts as
// fixup_dc_duration would. The average is weighted by each part's time under
// water, to the mm; without one from every part the samples give it.
export function joinFigures(parts: readonly PartFigures[]): PartFigures {
  const duration = parts.reduce((sum, part) => sum + part.duration, 0)
  const averages = parts.map((part) => part.averageDepth)
  const known = <T>(values: (T | null)[]) =>
    values.filter((value): value is T => value != null)
  const minimums = known(parts.map((part) => part.minTemperature))
  const maximums = known(parts.map((part) => part.maxTemperature))
  return {
    duration,
    maxDepth: Math.max(...parts.map((part) => part.maxDepth)),
    averageDepth: averages.every((average) => average != null)
      ? lrint(
          parts.reduce(
            (sum, part) => sum + part.averageDepth! * 1000 * part.duration,
            0
          ) / duration
        ) / 1000
      : null,
    minTemperature: minimums.length ? Math.min(...minimums) : null,
    maxTemperature: maximums.length ? Math.max(...maximums) : null,
  }
}

const surface = (time: number): Sample => ({
  time,
  depth: 0,
  temperature: null,
  pressure: null,
})

// One timeline from the parts, each shifted by its offset. The watch starts
// and ends a dive at about 1.2 m, so a 0 m sample is added a second after
// one part and before the next, as the chart closes a dive: without them the
// gap would count as time under water and draw at 1.2 m.
export function joinProfiles<E extends TimedEvent>(
  parts: readonly ProfilePart<E>[]
): { samples: Sample[]; events: E[] } {
  const samples: Sample[] = []
  const events: E[] = []
  for (const part of parts) {
    const shifted = part.samples.map((sample) => ({
      ...sample,
      time: sample.time + part.offset,
    }))
    const last = samples.at(-1)
    const first = shifted[0]
    if (last && first) {
      if (first.time <= last.time)
        throw new Error("The parts of a joined dive overlap")
      if (first.time - last.time > 2)
        samples.push(surface(last.time + 1), surface(first.time - 1))
    }
    samples.push(...shifted)
    for (const event of part.events)
      events.push({
        ...event,
        start: event.start + part.offset,
        end: event.end == null ? null : event.end + part.offset,
      })
  }
  return { samples, events }
}

// The joined figures with the first part's start, for the same-dive test and
// the review's comparison.
export const joinDives = (
  parts: readonly (PartFigures & { startTime: string })[]
) => ({ startTime: parts[0].startTime, ...joinFigures(parts) })
