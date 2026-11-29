import {
  kelvinToCelsius,
  joinFigures,
  joinProfiles,
  maxJoinGap,
  partOffsets,
  type PartFigures,
} from "@shylog/core"
import { DOMParser } from "@xmldom/xmldom"

import type { Db } from "../db/open.ts"
import { prepared } from "../db/prepared.ts"
import { sampleTemperatures } from "../derived.ts"
import { importDive, type ImportedDive } from "../import/apply.ts"
import { selectEvents, selectSamples } from "../profile.ts"
import { uddfNamespace } from "../uddf/shylog-namespace.ts"
import { saveDive, storedDive, validDive, type Fields } from "./dive.ts"
import {
  metaOf,
  recordDiffering,
  recordFilled,
  type Meta,
} from "./field-meta.ts"
import { Rejected } from "./rejected.ts"

// Merge with next dive (see Dives the computer split in the spec): two dives
// already in the log that are the halves of one the watch split, joined as
// Subsurface's Merge dives joins one computer's dives. The earlier dive
// keeps its id and values; the later one's computer dive joins its profile.

// Figures the joined computer dive gives afresh, rather than either half.
const figures = [
  "duration",
  "maxDepth",
  "averageDepth",
  "minTemperature",
  "maxTemperature",
] as const satisfies (keyof PartFigures)[]

// The later dive's values fill only what the earlier one lacks, and never a
// field whose partner it has, which a rule ties to it.
const tied: Record<string, string> = {
  visibility: "visibilityRating",
  visibilityRating: "visibility",
  startPressure: "endPressure",
  endPressure: "startPressure",
  nitrox: "oxygen",
  oxygen: "nitrox",
}
const own = new Set([
  ...figures,
  "startTime",
  "surfaceInterval",
  "notes",
  "buddies",
  "diveProfessionals",
  "tags",
])

const column = (field: string) =>
  field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

interface Half {
  id: string
  fields: Fields
  meta: Map<string, Meta>
  model: string | null
  // On the computer's clock, from its fingerprints: its first part's.
  computerStart: string
  start: string
  samples: ReturnType<ReturnType<typeof selectSamples>["all"]>
  parts: { offset: number; fragment: string }[]
}

function half(db: Db, id: string): Half {
  const meta = metaOf(db, id)
  const stored = storedDive(db, id, meta)
  if (!stored || stored.deleted) throw new Rejected("No such dive", 404)
  const row = prepared<
    [string],
    { model: string | null; start: string; computerStart: string | null }
  >(
    db,
    `SELECT computer_model AS model, start_time AS start,
       (SELECT min(substr(fingerprint, 1, 19)) FROM fingerprints
         WHERE dive_id = dives.id) AS computerStart
     FROM dives WHERE id = ?`
  ).get(id)!
  const parts = prepared<[string], { offset: number; fragment: string }>(
    db,
    "SELECT offset_seconds AS offset, fragment FROM import_raw WHERE dive_id = ? ORDER BY part"
  ).all(id)
  if (!row.computerStart || !parts.length)
    throw new Rejected("Only dives with a dive computer's profile merge", 409)
  return {
    id,
    fields: stored.fields,
    meta,
    model: row.model,
    computerStart: row.computerStart,
    start: row.start,
    samples: selectSamples(db).all(id),
    parts,
  }
}

// A part's figures from the export it came in, as the log can't always say:
// a hand value the computer agreed with keeps no reading. Shylog's own
// export holds the hand values, so a dive restored from it merges on those.
function partFigures(fragment: string) {
  const root = new DOMParser().parseFromString(fragment, "text/xml")
  const value = (name: string) => {
    const text = root.getElementsByTagNameNS(uddfNamespace, name)[0]
      ?.textContent
    return text?.trim() ? Number(text) : null
  }
  const lowest = value("lowesttemperature")
  return {
    duration: value("diveduration") ?? 0,
    maxDepth: value("greatestdepth") ?? 0,
    averageDepth: value("averagedepth"),
    minTemperature: lowest == null ? null : kelvinToCelsius(lowest),
    maxTemperature: null,
  }
}

// The live dive after `id` in the log's order, by local start time and then
// the order dives were written, as dive numbers count them.
const nextDive = (db: Db, id: string) =>
  prepared<[string, string], string>(
    db,
    `SELECT later.id FROM dives AS this, dives AS later
     WHERE this.id = ? AND later.deleted_at IS NULL AND later.id != ?
       AND (later.start_time > this.start_time
         OR (later.start_time = this.start_time AND later.seq > this.seq))
     ORDER BY later.start_time, later.seq LIMIT 1`
  )
    .pluck()
    .get(id, id)

// Merges `from` into `into`, the dive before it. Refuses dives that aren't
// one after the other, on one computer, within 30 minutes of each other.
export function mergeDives(db: Db, intoId: string, fromId: string) {
  const into = half(db, intoId)
  const from = half(db, fromId)
  if (nextDive(db, intoId) !== fromId)
    throw new Rejected("Only a dive and the one after it merge", 409)
  if (into.model !== from.model)
    throw new Rejected("These dives are from different dive computers", 409)
  const [, offset] = partOffsets([into.computerStart, from.computerStart])
  // From the earlier dive's last sample, which is the watch's own even where
  // the stored figures are hand values (a dive from Shylog's own export).
  const gap = offset - (into.samples.at(-1)?.time ?? 0)
  if (gap <= 0) throw new Rejected("These dives overlap", 409)
  if (gap > maxJoinGap)
    throw new Rejected(
      "Only a dive that starts within 30 minutes of this one's end merges",
      409
    )

  mergeOwnValues(db, into, from)

  let profile
  try {
    profile = joinProfiles([
      {
        offset: 0,
        samples: into.samples,
        events: selectEvents(db).all(intoId),
      },
      { offset, samples: from.samples, events: selectEvents(db).all(fromId) },
    ])
  } catch {
    throw new Rejected("These dives overlap", 409)
  }
  const joined = joinFigures(
    [...into.parts, ...from.parts].map((part) => partFigures(part.fragment))
  )
  // As an import takes a part's minimum: its export's if it gave one, else
  // its samples'. The maximum is the samples'.
  const halfMinimum = (half: Half) => {
    const given = half.parts
      .map((part) => partFigures(part.fragment).minTemperature)
      .filter((value) => value != null)
    return given.length
      ? Math.min(...given)
      : sampleTemperatures(half.samples).min
  }
  const minimums = [halfMinimum(into), halfMinimum(from)].filter(
    (value) => value != null
  )
  joined.minTemperature = minimums.length ? Math.min(...minimums) : null
  joined.maxTemperature = sampleTemperatures(profile.samples).max
  const computer: Fields = { ...joined }
  const endPressure =
    from.meta.get("endPressure")?.source === "computer"
      ? from.fields.endPressure
      : undefined
  if (endPressure !== undefined) computer.endPressure = endPressure
  const [first, ...later] = into.parts
  const dive: ImportedDive = {
    computer,
    hand: {},
    site: null,
    people: [],
    trip: null,
    diveCentre: null,
    computerModel: into.model,
    samples: profile.samples,
    events: profile.events,
    fragment: first.fragment,
    joined: [
      ...later,
      ...from.parts.map((part) => ({ ...part, offset: part.offset + offset })),
    ],
  }
  // Its own gas stays: the halves breathed the same one.
  importDive(db, intoId, dive, true, false, new Set())
  // A figure neither half gave, such as an average from a part with none,
  // goes back to the samples rather than keeping the first half's; beside a
  // hand value, the first half's reading goes rather than pass as the dive's.
  for (const field of figures) {
    if (joined[field] != null) continue
    const meta = into.meta.get(field)
    if (meta?.source === "computer") {
      prepared(db, `UPDATE dives SET ${column(field)} = NULL WHERE id = ?`).run(
        intoId
      )
      prepared(
        db,
        "DELETE FROM field_meta WHERE dive_id = ? AND field = ?"
      ).run(intoId, field)
    } else if (meta?.computerValue != null)
      prepared(
        db,
        "UPDATE field_meta SET computer_value = NULL, dismissed = 0 WHERE dive_id = ? AND field = ?"
      ).run(intoId, field)
  }

  prepared(db, "UPDATE fingerprints SET dive_id = ? WHERE dive_id = ?").run(
    intoId,
    fromId
  )
  for (const table of [
    "field_meta",
    "samples",
    "events",
    "dive_buddies",
    "dive_professionals",
    "dive_tags",
    "import_raw",
  ])
    prepared(db, `DELETE FROM ${table} WHERE dive_id = ?`).run(fromId)
  prepared(db, "DELETE FROM dives WHERE id = ?").run(fromId)
  return true
}

// The later dive's details the earlier one lacks, with their sources; notes
// joined, and people and tags together, a person on both keeping the
// earlier dive's role. The Unknown site, which no one chose, counts as none.
function mergeOwnValues(db: Db, into: Half, from: Half) {
  const next: Fields = { ...into.fields }
  const filled = new Map<string, Meta["source"]>()
  // Computer readings kept beside the later dive's hand values taken.
  const readings = new Map<string, string | number>()
  // A computer value the diver cleared stays an empty hand value, as no
  // import refills one (see handEdit).
  const empty = (field: keyof Fields) =>
    (next[field] === undefined && into.meta.get(field)?.source !== "hand") ||
    (field === "siteId" && !into.meta.has(field))
  for (const [key, value] of Object.entries(from.fields)) {
    const field = key as keyof Fields
    const partner = tied[field] as keyof Fields | undefined
    if (own.has(field) || !empty(field) || (partner && !empty(partner)))
      continue
    // The Unknown site has no source and stays the earlier dive's.
    const source = from.meta.get(field)?.source
    if (!source) continue
    next[field] = value
    filled.set(field, source)
    const reading = from.meta.get(field)?.computerValue
    if (reading != null) readings.set(field, reading)
  }
  const sourceOf = (field: string) =>
    [into.meta.get(field)?.source, from.meta.get(field)?.source].includes(
      "hand"
    )
      ? "hand"
      : "computer"
  const notes = [into.fields.notes, from.fields.notes].filter(Boolean)
  if (from.fields.notes) {
    next.notes = notes.join("\n\n")
    filled.set("notes", sourceOf("notes"))
  }
  const list = (fields: Fields, field: keyof Fields) =>
    (fields[field] as string[] | undefined) ?? []
  const buddies = list(into.fields, "buddies")
  const professionals = list(into.fields, "diveProfessionals")
  const union = (field: keyof Fields, others: readonly string[]) => {
    const added = list(from.fields, field).filter(
      (id) => !list(next, field).includes(id) && !others.includes(id)
    )
    if (!added.length) return
    next[field] = [...list(next, field), ...added]
    filled.set(field, sourceOf(field))
  }
  union("buddies", professionals)
  union("diveProfessionals", buddies)
  union("tags", [])
  if (!filled.size) return
  const after = validDive(db, next)
  saveDive(db, into.id, after)
  // A hand value's row stays, with any computer reading kept beside it; a
  // hand value taken from the later dive brings its reading too. A value the
  // schema dropped, such as a course on a dive that isn't training, has none.
  for (const [field, source] of filled) {
    if (into.meta.get(field)?.source === "hand") continue
    if (after[field as keyof Fields] === undefined) continue
    const reading = readings.get(field)
    if (reading != null) recordDiffering(db, into.id, field, reading)
    else recordFilled(db, into.id, field, source)
  }
}
