import { partOffsets } from "@shylog/core"

import type { Db } from "../db/open.ts"
import { prepared } from "../db/prepared.ts"
import { fingerprint } from "../import/fingerprint.ts"
import { write } from "../journal.ts"
import { mandatoryStopRows } from "../profile.ts"
import { readUddf } from "../uddf/reader.ts"

// Mandatory stops for dives already in the log, which came in through
// Subsurface's export and so have none: the watch is read again and each
// dive it matches by fingerprint gets the stops it holds (see Downloading
// from the dive computer in the spec). Nothing else on the dive changes.

export interface Stop {
  start: number
  end: number | null
}

// Each downloaded dive with stops matching a log dive without any, deleted
// ones too. A split dive's parts' stops shift to their times in it; a log
// dive one downloaded dive matches twice is left alone, named in `twice`.
export function stopsToAdd(db: Db, uddf: string) {
  const owner = prepared<[string], string>(
    db,
    "SELECT dive_id FROM fingerprints WHERE fingerprint = ?"
  ).pluck()
  const has = prepared<[string], number>(
    db,
    "SELECT 1 FROM events WHERE dive_id = ? AND type = 'mandatory-stop'"
  ).pluck()
  // A fingerprint starts with the start on the computer's clock, and a
  // joined dive's first part starts first.
  const firstStart = prepared<[string], string>(
    db,
    "SELECT min(substr(fingerprint, 1, 19)) FROM fingerprints WHERE dive_id = ?"
  ).pluck()
  const matched = readUddf(uddf).flatMap((dive) => {
    const stops = dive.events
      .filter((event) => event.type === "mandatory-stop")
      .map(({ start, end }) => ({ start, end }))
    const print = fingerprint(dive)
    const diveId = stops.length ? owner.get(print) : undefined
    if (!diveId || has.get(diveId)) return []
    const offset = partOffsets([firstStart.get(diveId)!, dive.startTime])[1]
    return [{ diveId, print, startTime: dive.startTime, offset, stops }]
  })
  const groups = new Map<string, typeof matched>()
  for (const found of matched)
    groups.set(found.diveId, [...(groups.get(found.diveId) ?? []), found])
  type Found = { diveId: string; startTime: string; stops: Stop[] }
  const found: Found[] = []
  const twice: Found[] = []
  for (const [diveId, parts] of groups) {
    if (new Set(parts.map((part) => part.print)).size < parts.length) {
      twice.push(
        ...parts.map(({ diveId, startTime, stops }) => ({
          diveId,
          startTime,
          stops,
        }))
      )
      continue
    }
    parts.sort((a, b) => a.offset - b.offset)
    found.push({
      diveId,
      startTime: parts[0].startTime,
      stops: parts.flatMap(({ offset, stops }) =>
        stops.map(({ start, end }) => ({
          start: start + offset,
          end: end == null ? null : end + offset,
        }))
      ),
    })
  }
  return { found, twice }
}

// Replayed as journalled. The dive's count of Events rows its stops take
// (one where each became mandatory, one where it was cleared) moves too.
export function insertStops(db: Db, diveId: string, stops: Stop[]) {
  const event = prepared(
    db,
    "INSERT INTO events (dive_id, type, start_seconds, end_seconds) VALUES (?, 'mandatory-stop', ?, ?)"
  )
  for (const { start, end } of stops) event.run(diveId, start, end)
  prepared(
    db,
    "UPDATE dives SET mandatory_stop_events = mandatory_stop_events + ? WHERE id = ?"
  ).run(mandatoryStopRows(stops), diveId)
}

// Finds and adds them in one transaction, an entry for each dive, so a
// write in between can't make a dive look stopless twice.
export function addStops(db: Db, uddf: string) {
  return write(db, (journal) => {
    const result = stopsToAdd(db, uddf)
    for (const { diveId, stops } of result.found) {
      insertStops(db, diveId, stops)
      journal({ type: "addMandatoryStops", payload: { diveId, stops } })
    }
    return result
  })
}
