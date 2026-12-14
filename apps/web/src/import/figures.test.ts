import { describe, expect, it } from "vitest"

import {
  andList,
  dropPicks,
  figureCounts,
  noFigures,
  setAll,
  setOne,
  sideOf,
  takes,
  type Figures,
} from "./figures"

const cells = [
  { diveId: "dive-1", key: "maxDepth" as const },
  { diveId: "dive-2", key: "maxDepth" as const },
]

describe("whose figures each dive keeps", () => {
  it("keeps yours until told otherwise", () => {
    expect(takes(noFigures, "dive-1", "maxDepth")).toBe(false)
    expect(sideOf(noFigures, cells)).toBe("yours")
  })

  it("takes the computer's on every dive, and drops their own picks", () => {
    const picked = setOne(noFigures, "dive-1", ["maxDepth"], true)
    expect(sideOf(picked, cells)).toBeNull()
    const all = setAll(picked, ["maxDepth"], true)
    expect(all).toEqual({ adopt: ["maxDepth"], picks: {} })
    expect(sideOf(all, cells)).toBe("computer")
    expect(setAll(all, ["maxDepth"], false)).toEqual(noFigures)
  })

  it("keeps a dive's pick only where it differs from every dive's", () => {
    const all: Figures = { adopt: ["maxDepth"], picks: {} }
    const kept = setOne(all, "dive-2", ["maxDepth"], false)
    expect(kept.picks).toEqual({ "dive-2": { maxDepth: false } })
    expect(takes(kept, "dive-1", "maxDepth")).toBe(true)
    expect(takes(kept, "dive-2", "maxDepth")).toBe(false)
    // Set back, nothing is left behind.
    expect(setOne(kept, "dive-2", ["maxDepth"], true)).toEqual(all)
  })

  it("leaves other figures' picks when one figure is set for every dive", () => {
    const both = setOne(noFigures, "dive-1", ["maxDepth", "duration"], true)
    expect(setAll(both, ["maxDepth"], false).picks).toEqual({
      "dive-1": { duration: true },
    })
  })
})

describe("dropPicks", () => {
  it("drops the named dives' picks, and returns the same figures when none had any", () => {
    const picked = setOne(noFigures, "dive-1", ["maxDepth"], true)
    expect(dropPicks(picked, ["dive-1"])).toEqual(noFigures)
    expect(dropPicks(picked, ["dive-2"])).toBe(picked)
  })
})

describe("figureCounts", () => {
  it("names one dive's figures without counts", () => {
    expect(figureCounts([["maxDepth"]])).toBe("Max depth")
    expect(figureCounts([["duration", "maxDepth"]])).toBe(
      "Max depth and duration"
    )
  })

  it("says both, or all of them, where every dive differs on a figure", () => {
    expect(figureCounts([["maxDepth"], ["maxDepth"]])).toBe("Max depth on both")
    expect(figureCounts([["maxDepth", "duration"], ["maxDepth"]])).toBe(
      "Max depth on both, duration on 1"
    )
    expect(
      figureCounts([
        ["start", "maxDepth", "water"],
        ["start", "maxDepth"],
        ["start"],
      ])
    ).toBe("Start time on all 3, max depth on 2, water temperature on 1")
  })

  it("says dives once, after the first count, in Choose each's order", () => {
    expect(figureCounts([["gas", "start"], ["start"], ["water"]])).toBe(
      "Start time on 2 dives, water temperature on 1, gas on 1"
    )
    expect(figureCounts([["duration"], ["maxDepth", "duration"]])).toBe(
      "Max depth on 1 dive, duration on both"
    )
  })
})

describe("andList", () => {
  it("joins a list as a sentence does", () => {
    expect(andList(["depth"])).toBe("depth")
    expect(andList(["depth", "duration"])).toBe("depth and duration")
    expect(andList(["depth", "duration", "gas"])).toBe(
      "depth, duration and gas"
    )
  })
})
