import type { ComparedField, DiveId } from "@shylog/core"

import type { Dive } from "@/data/db"

import {
  compareRows,
  keyFields,
  type CompareKey,
  type CompareRow,
} from "./compare"
import type { Review } from "./review"

// Whose figure each paired dive keeps where it differs from the computer's
// (see Figures that differ in the spec): one side for every dive, and a
// dive's own pick over it from Choose each or its page. True takes the
// computer's.
export type Picks = Record<string, Partial<Record<CompareKey, boolean>>>

export interface Figures {
  // The figures every dive takes from the computer unless picked otherwise.
  adopt: CompareKey[]
  picks: Picks
  // Set by any choice the diver makes, so the peek stops counting the
  // figures as a question to check, Keep yours tapped again included.
  answered?: true
}

export const noFigures: Figures = { adopt: [], picks: {} }

// A figure's card title, and its name in a line of text.
export const figureNames: Record<CompareKey, { title: string; noun: string }> =
  {
    start: { title: "Start time", noun: "start time" },
    maxDepth: { title: "Max depth", noun: "depth" },
    averageDepth: { title: "Average depth", noun: "average depth" },
    duration: { title: "Duration", noun: "duration" },
    water: { title: "Water temperature", noun: "water temperature" },
    gas: { title: "Gas", noun: "gas" },
  }

const order = Object.keys(figureNames) as CompareKey[]

export const takes = (figures: Figures, diveId: string, key: CompareKey) =>
  figures.picks[diveId]?.[key] ?? figures.adopt.includes(key)

// A paired dive with the figures it differs on, as Compare shows them.
export interface Differing {
  diveId: DiveId
  pair: Review["paired"][number]
  rows: CompareRow[]
}

export function differing(
  paired: Review["paired"],
  hands: ReadonlyMap<string, Dive>
): Differing[] {
  const found: Differing[] = []
  for (const pair of paired) {
    const rows = compareRows(pair.entry.dive, hands.get(pair.diveId)).filter(
      (row) => row.differs
    )
    if (rows.length) found.push({ diveId: pair.diveId, pair, rows })
  }
  return found
}

// Choose each's cards: one per figure that differs on any dive, with the
// dives it differs on, in the review's order.
export function byFigure(list: readonly Differing[]) {
  return order
    .map((key) => ({
      key,
      dives: list.flatMap((item) => {
        const row = item.rows.find((found) => found.key === key)
        return row ? [{ ...item, row }] : []
      }),
    }))
    .filter((card) => card.dives.length > 0)
}

// Which side a set of dives' figures is on: null when they are mixed.
export function sideOf(
  figures: Figures,
  cells: readonly { diveId: string; key: CompareKey }[]
): "yours" | "computer" | null {
  const taken = cells.filter(({ diveId, key }) => takes(figures, diveId, key))
  if (!taken.length) return "yours"
  return taken.length === cells.length ? "computer" : null
}

// One side for every dive, for the given figures: their dives' own picks go.
export function setAll(
  figures: Figures,
  keys: readonly CompareKey[],
  take: boolean
): Figures {
  const adopt = figures.adopt.filter((key) => !keys.includes(key))
  if (take) adopt.push(...keys)
  const picks: Picks = {}
  for (const [diveId, own] of Object.entries(figures.picks)) {
    const left = Object.fromEntries(
      Object.entries(own).filter(([key]) => !keys.includes(key as CompareKey))
    )
    if (Object.keys(left).length) picks[diveId] = left
  }
  return { ...figures, adopt, picks }
}

// One dive's side for the given figures, kept only where it differs from
// every dive's, so setting it back leaves nothing behind.
export function setOne(
  figures: Figures,
  diveId: string,
  keys: readonly CompareKey[],
  take: boolean
): Figures {
  const own = { ...figures.picks[diveId] }
  for (const key of keys)
    if (figures.adopt.includes(key) === take) delete own[key]
    else own[key] = take
  const picks = { ...figures.picks }
  if (Object.keys(own).length) picks[diveId] = own
  else delete picks[diveId]
  return { ...figures, picks }
}

// The dives' own picks gone, for dives whose pairing changed or that were
// edited elsewhere: a pick was made against the values the diver saw.
export function dropPicks(
  figures: Figures,
  diveIds: Iterable<string>
): Figures {
  const picks = { ...figures.picks }
  let dropped = false
  for (const diveId of diveIds)
    if (diveId in picks) {
      delete picks[diveId]
      dropped = true
    }
  return dropped ? { ...figures, picks } : figures
}

// Apply's `adoptFor`: the fields each paired dive takes from the computer,
// only where it differs, so a pick never reaches a dive it didn't change.
export function adoptFor(
  list: readonly Differing[],
  figures: Figures
): Record<DiveId, ComparedField[]> {
  const result: Record<DiveId, ComparedField[]> = {}
  for (const { diveId, rows } of list) {
    const fields = rows
      .filter((row) => takes(figures, diveId, row.key))
      .flatMap((row) => keyFields[row.key])
    if (fields.length) result[diveId] = fields
  }
  return result
}

// "Max depth on both, duration on 1": each figure with how many of the
// dives differ on it, in Choose each's order, counted only where the
// heading's count of dives doesn't already say it.
export function figureCounts(list: readonly (readonly CompareKey[])[]) {
  const total = list.length
  const found = order.flatMap((key) => {
    const count = list.filter((keys) => keys.includes(key)).length
    return count ? [{ key, count }] : []
  })
  const label = (key: CompareKey, at: number) =>
    at ? figureNames[key].title.toLowerCase() : figureNames[key].title
  if (total === 1) {
    const names = found.map(({ key }) => figureNames[key].title.toLowerCase())
    const line = andList(names)
    return line.charAt(0).toUpperCase() + line.slice(1)
  }
  return found
    .map(({ key, count }, at) => {
      const on =
        count === total
          ? total === 2
            ? "both"
            : `all ${total}`
          : at
            ? `${count}`
            : `${count} ${count === 1 ? "dive" : "dives"}`
      return `${label(key, at)} on ${on}`
    })
    .join(", ")
}

// "depth", "depth and duration", "depth, duration and gas".
export const andList = (items: readonly string[]) =>
  items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`
