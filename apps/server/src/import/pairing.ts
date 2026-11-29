import {
  canJoin,
  joinDives,
  likelySame,
  localSeconds,
  type ComparableDive,
  type DiveId,
} from "@shylog/core"

export interface HandDive extends ComparableDive {
  id: DiveId
}

// A computer dive with its start already shifted to site time.
export interface ShiftedDive extends ComparableDive {
  ref: string
  computerModel?: string | null
}

const gap = (a: ComparableDive, b: ComparableDive) =>
  Math.abs(localSeconds(a.startTime) - localSeconds(b.startTime))

// One day's pairs, by closest start among those that pass Subsurface's
// same-dive test, each dive in one pair at most. Ties go to the earlier
// hand dive, then the earlier computer dive, so a proposal never depends
// on the order the rows came in. Keyed by the computer dive's ref.
export function pairDay(
  hands: readonly HandDive[],
  computers: readonly ShiftedDive[]
): Map<string, DiveId> {
  const candidates = hands
    .flatMap((hand) =>
      computers
        .filter((computer) => likelySame(hand, computer))
        .map((computer) => ({ hand, computer, gap: gap(hand, computer) }))
    )
    .sort(
      (a, b) =>
        a.gap - b.gap ||
        a.hand.startTime.localeCompare(b.hand.startTime) ||
        a.computer.startTime.localeCompare(b.computer.startTime)
    )
  const pairs = new Map<string, DiveId>()
  const taken = new Map<DiveId, ShiftedDive>()
  for (const { hand, computer } of candidates) {
    if (pairs.has(computer.ref) || taken.has(hand.id)) continue
    pairs.set(computer.ref, hand.id)
    taken.set(hand.id, computer)
  }
  joinSplitDives(hands, computers, pairs, taken)
  return pairs
}

// The figures of computer dives joined as one, for the same-dive test.
export const joined = (parts: readonly ShiftedDive[]): ComparableDive =>
  joinDives(
    parts.map((part) => ({
      ...part,
      minTemperature: null,
      maxTemperature: null,
    }))
  )

// Then dives the watch split: an unmatched hand dive takes the closest run of
// consecutive dives that together pass; a paired one takes the next only while
// that brings the duration closer, so the swim back isn't joined to it.
function joinSplitDives(
  hands: readonly HandDive[],
  computers: readonly ShiftedDive[],
  pairs: Map<string, DiveId>,
  taken: Map<DiveId, ShiftedDive>
) {
  const ordered = [...computers].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  )
  // The free dives that follow `last` as further parts, in order.
  const following = (last: ShiftedDive) => {
    const run: ShiftedDive[] = []
    for (const next of ordered.slice(ordered.indexOf(last) + 1)) {
      if (pairs.has(next.ref) || !canJoin(run.at(-1) ?? last, next)) break
      run.push(next)
    }
    return run
  }
  const off = (hand: HandDive, parts: readonly ShiftedDive[]) =>
    Math.abs(joined(parts).duration - hand.duration)
  const byStart = [...hands].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  )
  for (const hand of byStart) {
    const paired = taken.get(hand.id)
    let parts: ShiftedDive[] = []
    if (paired) {
      parts = [paired]
      for (const next of following(paired))
        if (
          likelySame(hand, joined([...parts, next])) &&
          off(hand, [...parts, next]) < off(hand, parts)
        )
          parts.push(next)
        else break
    } else {
      let closest = Infinity
      for (const first of ordered) {
        if (pairs.has(first.ref)) continue
        const run = [first]
        for (const next of following(first)) {
          run.push(next)
          const distance = gap(hand, first)
          if (likelySame(hand, joined(run)) && distance < closest) {
            closest = distance
            parts = [...run]
          }
        }
      }
    }
    for (const part of parts) pairs.set(part.ref, hand.id)
  }
}

// How far, in seconds, the nearest of the day's computer dives starts from
// a hand dive no computer dive was paired with; null on a day with none.
export function nearestStartGap(
  hand: HandDive,
  computers: readonly ShiftedDive[]
): number | null {
  return computers.length
    ? Math.min(...computers.map((computer) => gap(hand, computer)))
    : null
}
