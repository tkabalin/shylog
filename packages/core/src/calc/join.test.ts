import { describe, expect, it } from "vitest"

import { fixtureDive } from "../../test/fixture.ts"
import { underwater } from "./average-depth.ts"
import {
  canJoin,
  joinDives,
  joinFigures,
  joinGap,
  joinProfiles,
  partOffsets,
  type TimedEvent,
} from "./join.ts"
import { mergeDuplicateSamples, type Sample } from "./samples.ts"
import { chartPoints } from "./velocity.ts"

const at = (time: number, depth: number): Sample => ({
  time,
  depth,
  temperature: null,
  pressure: null,
})

// Two real D4i dives as the halves of one, the second starting 8 minutes
// after the first's last sample.
const first = fixtureDive(36)
const second = fixtureDive(37)
const firstSamples = mergeDuplicateSamples(first.samples)
const secondSamples = mergeDuplicateSamples(second.samples)
const offset = firstSamples.at(-1)!.time + 8 * 60

describe("joinProfiles", () => {
  const joined = joinProfiles<TimedEvent>([
    { offset: 0, samples: firstSamples, events: [{ start: 0, end: null }] },
    {
      offset,
      samples: secondSamples,
      events: [{ start: 30, end: 32 }],
    },
  ])

  it("starts and ends the gap at 0 m, a second off each part", () => {
    const last = firstSamples.at(-1)!.time
    // The D4i ends and starts a dive at about 1.2 m.
    expect(firstSamples.at(-1)!.depth).toBeGreaterThan(0.75)
    expect(secondSamples[0].depth).toBeGreaterThan(0.75)
    const gap = joined.samples.slice(
      firstSamples.length,
      firstSamples.length + 2
    )
    expect(gap).toEqual([at(last + 1, 0), at(offset - 1, 0)])
    expect(joined.samples).toHaveLength(
      firstSamples.length + secondSamples.length + 2
    )
  })

  it("leaves the time at the surface out of the time under water", () => {
    const parts =
      underwater(firstSamples)!.duration + underwater(secondSamples)!.duration
    // One second down to the surface and one back up.
    expect(underwater(joined.samples)!.duration).toBe(parts + 2)
  })

  it("draws the gap at the surface", () => {
    const points = chartPoints(joined.samples, [])
    const inGap = points.filter(
      (point) =>
        point.time > firstSamples.at(-1)!.time + 1 && point.time < offset - 1
    )
    expect(inGap.length).toBeGreaterThan(40)
    expect(inGap.every((point) => point.depth === 0)).toBe(true)
  })

  it("shifts the second part's events", () => {
    expect(joined.events).toEqual([
      { start: 0, end: null },
      { start: offset + 30, end: offset + 32 },
    ])
  })

  it("adds no surface samples across a gap of two seconds or less", () => {
    const { samples } = joinProfiles([
      { offset: 0, samples: [at(0, 1.2), at(10, 1.2)], events: [] },
      { offset: 12, samples: [at(0, 1.3)], events: [] },
    ])
    expect(samples.map((sample) => sample.time)).toEqual([0, 10, 12])
  })

  it("refuses parts that overlap", () => {
    expect(() =>
      joinProfiles([
        { offset: 0, samples: [at(0, 1.2), at(10, 1.2)], events: [] },
        { offset: 10, samples: [at(0, 1.3)], events: [] },
      ])
    ).toThrow("overlap")
  })
})

describe("joinFigures", () => {
  it("adds the durations and weights the average depth by them", () => {
    expect(
      joinFigures([
        {
          duration: 1200,
          maxDepth: 18.4,
          averageDepth: 12.003,
          minTemperature: 16,
          maxTemperature: 19,
        },
        {
          duration: 600,
          maxDepth: 9.1,
          averageDepth: 6.5,
          minTemperature: 17,
          maxTemperature: 20,
        },
      ])
    ).toEqual({
      duration: 1800,
      maxDepth: 18.4,
      // (12.003 × 1200 + 6.5 × 600) / 1800 = 10.16866…
      averageDepth: 10.169,
      minTemperature: 16,
      maxTemperature: 20,
    })
  })

  it("leaves the average to the samples when a part has none", () => {
    const part = {
      duration: 600,
      maxDepth: 9,
      averageDepth: 6,
      minTemperature: null,
      maxTemperature: null,
    }
    const joined = joinFigures([part, { ...part, averageDepth: null }])
    expect(joined.averageDepth).toBeNull()
    expect(joined.minTemperature).toBeNull()
  })
})

describe("partOffsets, joinGap and canJoin", () => {
  const part = (startTime: string, computerModel?: string | null) => ({
    startTime,
    duration: 2000,
    computerModel,
  })

  it("measure on the computer's clock", () => {
    expect(partOffsets(["2026-03-01T09:58:30", "2026-03-01T10:40:00"])).toEqual(
      [0, 2490]
    )
    expect(
      joinGap(part("2026-03-01T09:58:30"), part("2026-03-01T10:40:00"))
    ).toBe(490)
  })

  it("joins a later part on the same computer up to 30 minutes on", () => {
    const first = part("2026-03-01T09:00:00", "Suunto D4i")
    // 2000 s is 33:20, so these start 0, 30 and 31 minutes after it ends.
    expect(canJoin(first, part("2026-03-01T09:33:20", "Suunto D4i"))).toBe(true)
    expect(canJoin(first, part("2026-03-01T10:03:20", "Suunto D4i"))).toBe(true)
    expect(canJoin(first, part("2026-03-01T10:04:20", "Suunto D4i"))).toBe(
      false
    )
    expect(canJoin(first, part("2026-03-01T09:33:19", "Suunto D4i"))).toBe(
      false
    )
    expect(canJoin(first, part("2026-03-01T09:40:00", "Zoop Novo"))).toBe(false)
    expect(canJoin(first, part("2026-03-01T09:40:00", null))).toBe(false)
    // A preview stored before models were kept can't tell, so allows it.
    expect(canJoin(first, part("2026-03-01T09:40:00"))).toBe(true)
  })

  it("joinDives starts at the first part", () => {
    const figures = {
      duration: 600,
      maxDepth: 9,
      averageDepth: 6,
      minTemperature: null,
      maxTemperature: null,
    }
    expect(
      joinDives([
        { ...figures, startTime: "2026-03-01T09:00:00" },
        { ...figures, startTime: "2026-03-01T09:20:00" },
      ])
    ).toEqual({ ...figures, duration: 1200, startTime: "2026-03-01T09:00:00" })
  })
})
