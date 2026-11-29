import {
  joinFigures,
  joinGap,
  joinProfiles,
  maxJoinGap,
  partOffsets,
} from "@shylog/core"

import { Rejected } from "../apply/rejected.ts"
import type { ReadDive } from "../uddf/reader.ts"
import { computerTemperatures } from "./preview.ts"

// A later part's fragment and its start in seconds after the first part's.
export interface JoinedPart {
  offset: number
  fragment: string
}

// The computer dives of a dive the watch split, as one (see Dives the computer
// split in the spec). Each must be on the same computer, and in order.
export function joinReads(parts: readonly ReadDive[]): {
  read: ReadDive
  joined: JoinedPart[]
} {
  const [first, ...later] = parts
  if (later.some((part) => part.computerModel !== first.computerModel))
    throw new Rejected(
      "The parts of a joined dive are from different dive computers",
      422,
      ["pairs"]
    )
  // The review only joins dives that can be parts, but a request is checked
  // all the same, as the schema no longer refuses a dive paired twice.
  for (const [i, part] of later.entries()) {
    const gap = joinGap(parts[i], part)
    if (gap < 0)
      throw new Rejected("The parts of a joined dive overlap", 422, ["pairs"])
    if (gap > maxJoinGap)
      throw new Rejected(
        "The parts of a joined dive are more than 30 minutes apart",
        422,
        ["pairs"]
      )
  }
  const offsets = partOffsets(parts.map((part) => part.startTime))
  let profile
  try {
    profile = joinProfiles(
      parts.map((part, i) => ({
        offset: offsets[i],
        samples: part.samples,
        events: part.events,
      }))
    )
  } catch {
    throw new Rejected("The parts of a joined dive overlap", 422, ["pairs"])
  }
  const temperatures = parts.map(computerTemperatures)
  const figures = joinFigures(
    parts.map((part, i) => ({
      ...part,
      minTemperature: temperatures[i].min,
      maxTemperature: temperatures[i].max,
    }))
  )
  const notes = parts.flatMap((part) => (part.notes ? [part.notes] : []))
  return {
    read: {
      ...first,
      duration: figures.duration,
      maxDepth: figures.maxDepth,
      averageDepth: figures.averageDepth,
      // Only where a part's file gave one, as a lone dive's is.
      minTemperature: parts.some((part) => part.minTemperature != null)
        ? figures.minTemperature
        : null,
      // The cylinder is the same one throughout, ending as the last part does.
      endPressure: parts.at(-1)!.endPressure,
      notes: notes.length ? notes.join("\n\n") : null,
      samples: profile.samples,
      events: profile.events,
    },
    joined: later.map((part, i) => ({
      offset: offsets[i + 1],
      fragment: part.fragment!,
    })),
  }
}
