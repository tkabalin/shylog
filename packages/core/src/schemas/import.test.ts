import { describe, expect, it } from "vitest"

import {
  computerName,
  fileDives,
  importApplyRequest,
  importFile,
  importOffsetRequest,
  importPreviewSchema,
  isShort,
  unpairedReason,
} from "./import.ts"

const computerDive = {
  ref: "id119",
  day: "2026-07-22",
  computerStartTime: "2026-07-22T03:12:19",
  startTime: "2026-07-22T08:12:19",
  duration: 2520,
  maxDepth: 32.66,
  averageDepth: 18.4,
  minTemperature: 22,
  maxTemperature: 24,
  profile: [0, 32.66],
  unsupportedGas: false,
}

describe("importPreviewSchema", () => {
  it("takes a preview with each kind of dive", () => {
    const preview = {
      id: "import-1",
      basedOnVersion: "v1",
      revision: 2,
      createdAt: "2026-11-06T10:00:00.000Z",
      expiresAt: "2026-11-13T10:00:00.000Z",
      computerModel: "Suunto D4i",
      days: [{ date: "2026-07-22", estimatedOffset: 300, offset: 315 }],
      pairs: [{ computerDive, diveId: "dive-1" }],
      newDives: [{ ...computerDive, ref: "id120" }],
      unpaired: [{ diveId: "dive-2", day: "2026-07-22", nearestStartGap: 60 }],
      leftOut: [{ ...computerDive, ref: "id121", reason: "short" }],
      alreadyImported: 3,
    }
    expect(importPreviewSchema.parse(preview)).toEqual(preview)
  })

  it("refuses a computer dive with a zone on its start", () => {
    expect(
      importPreviewSchema.shape.newDives.safeParse([
        { ...computerDive, startTime: "2026-07-22T08:12:19Z" },
      ]).success
    ).toBe(false)
  })
})

describe("importOffsetRequest", () => {
  it("takes 15-minute steps up to 14 hours either way, or null to reset", () => {
    for (const offset of [-840, -15, 0, 15, 300, 840, null]) {
      expect(
        importOffsetRequest.safeParse({ date: "2026-07-22", offset }).success
      ).toBe(true)
    }
    for (const offset of [10, 855, -855, 7.5]) {
      expect(
        importOffsetRequest.safeParse({ date: "2026-07-22", offset }).success
      ).toBe(false)
    }
  })

  it("refuses a day that isn't a date", () => {
    expect(
      importOffsetRequest.safeParse({ date: "22 Jul", offset: 0 }).success
    ).toBe(false)
  })
})

describe("importApplyRequest", () => {
  const request = {
    revision: 0,
    pairs: [{ computerDive: "id119", diveId: "dive-1" }],
    add: ["id120"],
    include: ["id121"],
  }

  it("takes pairs, dives to add and left-out dives to include", () => {
    expect(importApplyRequest.parse(request)).toEqual({
      ...request,
      adopt: [],
      adoptFor: {},
    })
  })

  it("takes compared values to adopt, each once", () => {
    const adopt = ["maxDepth", "oxygen"]
    expect(importApplyRequest.parse({ ...request, adopt }).adopt).toEqual(adopt)
    for (const wrong of [["maxDepth", "maxDepth"], ["weight"]])
      expect(
        importApplyRequest.safeParse({ ...request, adopt: wrong }).success,
        wrong.join()
      ).toBe(false)
  })

  it("takes values to adopt on a paired dive, each once", () => {
    const adoptFor = { "dive-1": ["maxDepth", "duration"] }
    expect(importApplyRequest.parse({ ...request, adoptFor }).adoptFor).toEqual(
      adoptFor
    )
    for (const wrong of [
      { "dive-1": ["maxDepth", "maxDepth"] },
      { "dive-1": ["weight"] },
      // Not paired in this request.
      { "dive-2": ["maxDepth"] },
    ])
      expect(
        importApplyRequest.safeParse({ ...request, adoptFor: wrong }).success,
        JSON.stringify(wrong)
      ).toBe(false)
  })

  it("refuses a computer dive named twice", () => {
    expect(
      importApplyRequest.safeParse({ ...request, include: ["id120"] }).success
    ).toBe(false)
  })

  it("takes a logged dive paired twice, as a split dive's parts", () => {
    expect(
      importApplyRequest.safeParse({
        ...request,
        pairs: [
          { computerDive: "id119", diveId: "dive-1" },
          { computerDive: "id122", diveId: "dive-1" },
        ],
      }).success
    ).toBe(true)
  })
})

describe("fileDives", () => {
  it("counts every computer dive the file held, imported before or not", () => {
    const dive = { ref: "d" } as never
    expect(
      fileDives({
        pairs: [{ computerDive: dive, diveId: "dive-1" }],
        newDives: [dive, dive],
        leftOut: [dive],
        alreadyImported: 14,
      })
    ).toBe(18)
  })
})

describe("importFile", () => {
  const empty = { pairs: [], newDives: [], leftOut: [], alreadyImported: 3 }

  it("gives the file's days in order and its computer", () => {
    expect(
      importFile({
        ...empty,
        days: [
          { date: "2026-07-21", estimatedOffset: 0, offset: 0 },
          { date: "2026-07-18", estimatedOffset: 0, offset: 0 },
        ],
        computerModel: "Suunto D4i",
      })
    ).toEqual({
      dives: 3,
      from: "2026-07-18",
      to: "2026-07-21",
      computerModel: "Suunto D4i",
    })
  })

  it("has no days when every dive was imported before", () => {
    expect(importFile({ ...empty, days: [], computerModel: null })).toEqual({
      dives: 3,
      from: null,
      to: null,
      computerModel: null,
    })
  })
})

describe("unpairedReason", () => {
  const dive = (computerStartTime: string, duration: number) => ({
    computerStartTime,
    duration,
  })

  it("leaves out a dive from before the last download, else a blip", () => {
    const marker = "2026-07-22T08:00:00"
    expect(unpairedReason(dive("2026-07-21T08:00:00", 3000), marker)).toBe(
      "earlier"
    )
    expect(unpairedReason(dive("2026-07-22T08:00:00", 299), marker)).toBe(
      "short"
    )
    expect(unpairedReason(dive("2026-07-22T08:00:00", 300), null)).toBeNull()
    expect(isShort(299)).toBe(true)
  })
})

describe("computerName", () => {
  it("drops the maker, or says dive computer for none", () => {
    expect(computerName("Suunto Zoop Novo")).toBe("Zoop Novo")
    expect(computerName(null)).toBe("dive computer")
  })
})
