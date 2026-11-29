import { describe, expect, it } from "vitest"

import type { Dive } from "@/data/db"

import { nextToMerge } from "./merge-sheet"

const dive = (id: string, startTime: string, extra: Partial<Dive> = {}) =>
  ({
    id,
    startTime,
    duration: 2500,
    sparkline: [0, 30, 0],
    computerModel: "Suunto D4i",
    ...extra,
  }) as Dive

// 08:12 for 2500 s ends at 08:53:40.
const first = dive("dive-a", "2026-07-22T08:12:00")

describe("nextToMerge", () => {
  it("offers the next dive from the same computer up to 30 minutes on", () => {
    const second = dive("dive-b", "2026-07-22T09:23:40")
    const later = dive("dive-c", "2026-07-22T11:49:00")
    // Newest first, as the log view holds them.
    expect(nextToMerge(first, [later, second, first])).toBe(second)
    // Hand times can overlap the second half the computer split off.
    const overlapping = dive("dive-b", "2026-07-22T08:40:00")
    expect(nextToMerge(first, [overlapping, first])).toBe(overlapping)
    // A dive starting at the same time but written later is next, as the
    // log orders them.
    const same = dive("dive-b", first.startTime)
    expect(nextToMerge(first, [same, first])).toBe(same)
  })

  it("offers nothing further on, from another computer, or without profiles", () => {
    const far = dive("dive-b", "2026-07-22T09:23:41")
    expect(nextToMerge(first, [far, first])).toBeNull()
    const second = dive("dive-b", "2026-07-22T09:00:00")
    expect(
      nextToMerge(first, [
        { ...second, computerModel: "Suunto Zoop Novo" },
        first,
      ])
    ).toBeNull()
    expect(
      nextToMerge(first, [{ ...second, sparkline: null }, first])
    ).toBeNull()
    expect(nextToMerge(first, [{ ...second, draft: true }, first])).toBeNull()
    expect(
      nextToMerge({ ...first, sparkline: null }, [second, first])
    ).toBeNull()
    expect(nextToMerge(first, [first])).toBeNull()
  })
})
