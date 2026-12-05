import { describe, expect, it } from "vitest"

import type { Unfinished } from "@/data/unfinished"
import { testDive, testLog } from "@/dive/form/testing"
import {
  emptyValues,
  type FormValues,
  type NewEntity,
} from "@/dive/form/values"

import { dayDives, importedDives, overDive, suggestedDive } from "./unfinished"

// A new dive's form as it opens with the You tab's defaults.
const blank: FormValues = {
  ...emptyValues("2026-12-06"),
  cylinderMaterial: "aluminium",
  cylinderVolume: "12",
  weight: "6",
  visibility: "metres",
}
const draft = (typed: Partial<FormValues> = {}): Unfinished => ({
  id: "dive-draft",
  createdAt: "2026-12-06T10:00:00.000Z",
  updatedAt: "2026-12-06T10:00:00.000Z",
  values: { ...blank, ...typed },
  blank,
})

// An imported dive's form: the computer's figures, its own defaults.
const imported: FormValues = {
  ...emptyValues("2026-12-06"),
  time: "09:40",
  siteId: "site-unknown",
  duration: "52",
  maxDepth: "17.2",
  cylinderMaterial: "aluminium",
  cylinderVolume: "12",
  weight: "4",
  visibility: null,
}

describe("overDive", () => {
  it("takes what the diver typed and leaves the defaults the draft opened with", () => {
    const next = overDive(
      imported,
      draft({
        siteId: "site-za-long-beach",
        cylinderMaterial: "steel",
        startPressure: "200",
        surge: "moderate",
        visibilityMetres: "8",
      })
    )
    expect(next).toMatchObject({
      siteId: "site-za-long-beach",
      cylinderMaterial: "steel",
      startPressure: "200",
      surge: "moderate",
      visibility: "metres",
      visibilityMetres: "8",
      // Untouched defaults: the dive keeps its own.
      cylinderVolume: "12",
      weight: "4",
      // The computer's figures, which the draft left empty.
      time: "09:40",
      duration: "52",
      maxDepth: "17.2",
      date: "2026-12-06",
    })
  })

  it("lets a typed time win over the computer's, as any hand value does", () => {
    expect(overDive(imported, draft({ time: "09:30" })).time).toBe("09:30")
  })

  it("keeps the dive's date, which is how the draft found it", () => {
    const next = overDive(imported, draft({ date: "2026-12-05" }))
    expect(next.date).toBe("2026-12-06")
  })

  it("takes the gas as one value", () => {
    const next = overDive(
      { ...imported, nitrox: true, oxygen: "32" },
      draft({ oxygen: "31.5", nitrox: true })
    )
    expect(next).toMatchObject({ nitrox: true, oxygen: "31.5" })
  })

  it("keeps the computer's mix when the draft noted nitrox without one", () => {
    const next = overDive(
      { ...imported, nitrox: true, oxygen: "32" },
      draft({ nitrox: true })
    )
    expect(next).toMatchObject({ nitrox: true, oxygen: "32" })
  })

  it("adds people and tags, the draft's role winning, and notes after the dive's", () => {
    const next = overDive(
      {
        ...imported,
        buddies: ["person-sam"],
        tags: ["night"],
        notes: "From the boat",
      },
      draft({
        diveProfessionals: ["person-sam"],
        buddies: ["person-lerato"],
        tags: ["night", "drift"],
        notes: "Seven-gill cowsharks",
      })
    )
    expect(next.buddies).toEqual(["person-lerato"])
    expect(next.diveProfessionals).toEqual(["person-sam"])
    expect(next.tags).toEqual(["night", "drift"])
    expect(next.notes).toBe("From the boat\n\nSeven-gill cowsharks")
  })

  it("moves someone to the draft's role either way", () => {
    const next = overDive(
      { ...imported, diveProfessionals: ["person-lerato"] },
      draft({ buddies: ["person-lerato"] })
    )
    expect(next.buddies).toEqual(["person-lerato"])
    expect(next.diveProfessionals).toEqual([])
  })

  it("gives a dive with no notes the draft's, and doesn't add them twice", () => {
    const once = overDive(imported, draft({ notes: "Seven-gill cowsharks" }))
    expect(once.notes).toBe("Seven-gill cowsharks")
    // Added again, as when the draft outlived its first add.
    const twice = overDive(
      { ...imported, notes: "From the boat\n\nSeven-gill cowsharks" },
      draft({ notes: "Seven-gill cowsharks" })
    )
    expect(twice.notes).toBe("From the boat\n\nSeven-gill cowsharks")
  })

  it("adds notes that are only part of a paragraph of the dive's", () => {
    const next = overDive(
      { ...imported, notes: "Seals on the reef" },
      draft({ notes: "Seal" })
    )
    expect(next.notes).toBe("Seals on the reef\n\nSeal")
  })

  it("carries the entities the draft created", () => {
    const site: NewEntity = {
      kind: "site",
      id: "site-new",
      fields: { name: "Pyramid Rock", countryCode: "ZA" },
    }
    const next = overDive(imported, draft({ siteId: site.id, created: [site] }))
    expect(next.created).toEqual([site])
  })
})

describe("suggestedDive", () => {
  const log = (...dives: Parameters<typeof testDive>[0][]) => {
    const view = testLog({ dives: dives.map(testDive) })
    view.sites.set("site-unknown", {
      id: "site-unknown",
      name: "Unknown site",
      countryCode: "ZA",
      regionId: null,
      bodyOfWater: null,
      waterType: null,
      mapSite: null,
    } as never)
    return view
  }
  const sparkline = [0, 5, 10, 5, 0]
  const fresh = (id: string, startTime: string) => ({
    id,
    startTime,
    siteId: "site-unknown",
    sparkline,
  })

  it("suggests the one dive an import brought in that day", () => {
    const view = log(
      fresh("dive-a", "2026-12-06T09:40:00"),
      fresh("dive-b", "2026-12-07T09:40:00")
    )
    expect(suggestedDive(draft(), view)).toMatchObject({ id: "dive-a" })
  })

  it("never suggests a dive logged by hand, or one moved to its site", () => {
    const view = log(
      { id: "dive-hand", startTime: "2026-12-06T08:00:00" },
      {
        id: "dive-moved",
        startTime: "2026-12-06T11:00:00",
        siteId: "site-za-long-beach",
        sparkline,
      }
    )
    expect(suggestedDive(draft(), view)).toBeNull()
    // Though either can still be chosen.
    expect(dayDives(draft(), view).map((dive) => dive.id)).toEqual([
      "dive-hand",
      "dive-moved",
    ])
  })

  it("picks by start time between several, or leaves the choice", () => {
    const view = log(
      fresh("dive-a", "2026-12-06T09:40:00"),
      fresh("dive-b", "2026-12-06T12:10:00")
    )
    expect(suggestedDive(draft({ time: "11:30" }), view)).toMatchObject({
      id: "dive-b",
    })
    expect(suggestedDive(draft(), view)).toBe("choose")
  })

  it("leaves the choice among the imported dives only", () => {
    const view = log(
      fresh("dive-a", "2026-12-06T09:40:00"),
      { id: "dive-hand", startTime: "2026-12-06T10:30:00" },
      fresh("dive-b", "2026-12-06T12:10:00")
    )
    expect(importedDives(draft(), view).map((dive) => dive.id)).toEqual([
      "dive-a",
      "dive-b",
    ])
  })
})
