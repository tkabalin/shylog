import {
  underwater,
  type ImportApplyRequest,
  type ImportPreview,
} from "@shylog/core"
import { describe, expect, it } from "vitest"

import { copyOf, testDb } from "../../test/db.ts"
import { logByHand } from "../../test/hand.ts"
import { syntheticXml } from "../../test/uddf-fixtures.ts"
import { uddfSchemaErrors } from "../../test/uddf-schema.ts"
import { editDive } from "../apply/dive.ts"
import { mergeDives } from "../apply/merge-dives.ts"
import type { Db } from "../db/open.ts"
import { compare } from "../restore/compare.ts"
import { replay } from "../restore/replay.ts"
import { change } from "../routes/change.ts"
import { readUddf } from "../uddf/reader.ts"
import { writeUddf } from "../uddf/writer.ts"
import { applyImport } from "./apply.ts"
import { fingerprint } from "./fingerprint.ts"
import { joinReads } from "./join.ts"
import { storePreview } from "./preview.ts"

// split.uddf: fixture dive 63 (2500 s to 32.66 m, its last sample at 2502 s)
// and dive 64 (2660 s to 20.09 m) 8 minutes after it, as the halves of one
// dive the watch split, then dive 65 at 11:49 as it was.
const xml = syntheticXml("split.uddf")
const [first, second, later] = readUddf(xml)
const offset = 2502 + 480
const now = new Date("2026-11-29T10:00:00Z")

const proposed = (preview: ImportPreview): ImportApplyRequest => ({
  revision: preview.revision,
  pairs: preview.pairs.map(({ computerDive, diveId }) => ({
    computerDive: computerDive.ref,
    diveId,
  })),
  add: preview.newDives.map((dive) => dive.ref),
  include: [],
  adopt: [],
  adoptFor: {},
})
const all = (db: Db, sql: string, ...params: unknown[]) =>
  db.prepare(sql).all(...params) as Record<string, unknown>[]
const one = (db: Db, sql: string, ...params: unknown[]) =>
  db
    .prepare(sql)
    .pluck()
    .get(...params)
const samplesOf = (db: Db, id: string) =>
  all(db, "SELECT time, depth FROM samples WHERE dive_id = ? ORDER BY time", id)

// The whole dive logged by hand, timed as the watch's two halves add up.
function handLog() {
  const db = testDb()
  logByHand(db, [
    {
      id: "dive-whole",
      startTime: "2026-07-22T08:12:00",
      duration: 2500 + 2660,
      maxDepth: 32.7,
    },
  ])
  return db
}

describe("a dive the watch split, at import", () => {
  it("proposes both halves for the dive logged by hand", () => {
    const db = handLog()
    const preview = storePreview(db, xml, now)
    expect(
      preview.pairs.map(({ computerDive, diveId }) => [
        computerDive.ref,
        diveId,
      ])
    ).toEqual([
      [first.ref, "dive-whole"],
      [second.ref, "dive-whole"],
    ])
    expect(preview.newDives.map((dive) => dive.ref)).toEqual([later.ref])
    expect(preview.unpaired).toEqual([])
    expect(preview.days.map((day) => day.estimatedOffset)).toEqual([0])
    expect(preview.pairs[0].computerDive.computerModel).toBe("Suunto D4i")
  })

  it("estimates the day's clock from the halves alone", () => {
    const db = testDb()
    // The watch two hours behind, and the split dive the day's only one.
    logByHand(db, [
      {
        id: "dive-whole",
        startTime: "2026-07-22T10:12:00",
        duration: 2500 + 2660,
        maxDepth: 32.7,
      },
    ])
    const preview = storePreview(db, xml, now)
    expect(preview.days.map((day) => day.estimatedOffset)).toEqual([120])
    expect(preview.pairs.map((pair) => pair.diveId)).toEqual([
      "dive-whole",
      "dive-whole",
    ])
  })

  it("leaves a lone half and a blip after a dive alone", () => {
    const db = testDb()
    // Logged as the first half alone, which pairs with it; the second half
    // would take the duration further off, so it is a dive of its own.
    logByHand(db, [
      {
        id: "dive-first",
        startTime: "2026-07-22T08:12:00",
        duration: 2500,
        maxDepth: 32.7,
      },
    ])
    const preview = storePreview(db, xml, now)
    expect(preview.pairs.map((pair) => pair.computerDive.ref)).toEqual([
      first.ref,
    ])
    expect(preview.newDives.map((dive) => dive.ref)).toEqual([
      second.ref,
      later.ref,
    ])
  })

  it("joins the halves into one dive with both fingerprints", () => {
    const db = handLog()
    const snapshot = copyOf(db)
    const preview = storePreview(db, xml, now)
    const result = applyImport(db, preview.id, proposed(preview), now)
    expect(result).toMatchObject({ status: "applied", paired: 1, added: 1 })

    expect(
      all(
        db,
        "SELECT fingerprint, reason FROM fingerprints WHERE dive_id = 'dive-whole' ORDER BY fingerprint"
      )
    ).toEqual([
      { fingerprint: fingerprint(first), reason: "paired" },
      { fingerprint: fingerprint(second), reason: "paired" },
    ])
    expect(
      all(
        db,
        "SELECT part, offset_seconds AS offset FROM import_raw WHERE dive_id = 'dive-whole' ORDER BY part"
      )
    ).toEqual([
      { part: 0, offset: 0 },
      { part: 1, offset },
    ])

    // The halves' samples on one timeline, the surface between them at 0 m.
    const samples = samplesOf(db, "dive-whole")
    expect(samples).toHaveLength(
      first.samples.length + second.samples.length + 2
    )
    expect(samples.filter((sample) => sample.depth === 0)).toEqual([
      { time: 2503, depth: 0 },
      { time: offset - 1, depth: 0 },
    ])
    expect(samples.at(-1)!.time).toBe(offset + second.samples.at(-1)!.time)
    const ascents = (events: { type: string }[]) =>
      events.filter((event) => event.type === "ascent").length
    expect(
      one(
        db,
        "SELECT count(*) FROM events WHERE dive_id = 'dive-whole' AND type = 'ascent'"
      )
    ).toBe(ascents(first.events) + ascents(second.events))

    const row = db
      .prepare(
        "SELECT duration, max_depth AS maxDepth, average_depth AS averageDepth, sample_duration AS sampleDuration, computer_model AS model FROM dives WHERE id = 'dive-whole'"
      )
      .get() as Record<string, unknown>
    // The hand figures stay; the computer's max depth sits beside its own.
    expect(row).toMatchObject({
      duration: 5160,
      maxDepth: 32.7,
      model: "Suunto D4i",
    })
    // Weighted by the halves' times under water, to the mm.
    const average =
      Math.round(
        ((first.averageDepth! * 2500 + second.averageDepth! * 2660) / 5160) *
          1000
      ) / 1000
    expect(row.averageDepth).toBe(average)
    // The time at the surface is left out, but for the second down to it
    // and the one back.
    expect(row.sampleDuration).toBe(
      underwater(first.samples)!.duration +
        underwater(second.samples)!.duration +
        2
    )

    // An export holding either half again is already imported.
    const again = storePreview(db, xml, now)
    expect(again.alreadyImported).toBe(3)

    replay(snapshot, db)
    expect(compare(snapshot, db)).toEqual([])
  })

  it("exports one valid dive that reads back with the gap at the surface", () => {
    const db = handLog()
    const preview = storePreview(db, xml, now)
    applyImport(db, preview.id, proposed(preview), now)
    const exported = writeUddf(db).xml
    expect(uddfSchemaErrors(exported)).toEqual([])
    const dives = readUddf(exported)
    expect(dives).toHaveLength(2)
    const whole = dives[0]
    expect(whole.samples.filter((sample) => sample.depth === 0)).toHaveLength(2)
    // The second half's gas switch at its start isn't written again.
    expect(exported.match(/<switchmix/g)).toHaveLength(2)
  })

  it("refuses halves from different dive computers, that overlap, or far apart", () => {
    expect(() =>
      joinReads([first, { ...second, computerModel: "Suunto Zoop Novo" }])
    ).toThrow("different dive computers")
    expect(() =>
      joinReads([first, { ...second, startTime: first.startTime }])
    ).toThrow("overlap")
    // Dive 65 starts two hours after dive 64 ends.
    expect(() => joinReads([second, later])).toThrow("more than 30 minutes")
  })
})

describe("merging two dives already in the log", () => {
  // The split dive imported before joining existed: both halves added.
  function imported() {
    const db = testDb()
    const preview = storePreview(db, xml, now)
    applyImport(db, preview.id, proposed(preview), now)
    const ids = all(db, "SELECT id FROM dives ORDER BY start_time").map(
      (row) => row.id as string
    )
    return { db, ids }
  }
  const merge = (db: Db, into: string, from: string) =>
    change(db, () => mergeDives(db, into, from), {
      type: "mergeDives",
      payload: { into, from },
    })

  it("joins the later dive's profile and figures to the earlier one", () => {
    const { db, ids } = imported()
    const [into, from] = ids
    db.prepare("UPDATE dives SET notes = 'Second half' WHERE id = ?").run(from)
    const snapshot = copyOf(db)
    merge(db, into, from)

    expect(one(db, "SELECT count(*) FROM dives WHERE id = ?", from)).toBe(0)
    expect(
      one(db, "SELECT count(*) FROM fingerprints WHERE dive_id = ?", into)
    ).toBe(2)
    const row = db
      .prepare(
        "SELECT duration, max_depth AS maxDepth, average_depth AS averageDepth, number FROM dives WHERE id = ?"
      )
      .get(into) as Record<string, unknown>
    expect(row).toMatchObject({ duration: 5160, maxDepth: 32.66, number: 1 })
    expect(row.averageDepth).toBe(
      Math.round(
        ((first.averageDepth! * 2500 + second.averageDepth! * 2660) / 5160) *
          1000
      ) / 1000
    )
    expect(samplesOf(db, into).filter((sample) => sample.depth === 0)).toEqual([
      { time: 2503, depth: 0 },
      { time: offset - 1, depth: 0 },
    ])
    expect(
      all(
        db,
        "SELECT part, offset_seconds AS offset FROM import_raw WHERE dive_id = ? ORDER BY part",
        into
      )
    ).toEqual([
      { part: 0, offset: 0 },
      { part: 1, offset },
    ])
    // The later dive was the second; the one after it is now.
    expect(one(db, "SELECT number FROM dives WHERE id = ?", ids[2])).toBe(2)

    replay(snapshot, db)
    expect(compare(snapshot, db)).toEqual([])
  })

  it("keeps the earlier dive's hand values and adds the later one's details", () => {
    const db = testDb()
    logByHand(db, [
      {
        id: "dive-first",
        startTime: "2026-07-22T08:12:00",
        duration: 2400,
        maxDepth: 32.7,
        notes: "Potato bass",
        tags: ["drift"],
      },
      {
        id: "dive-second",
        startTime: "2026-07-22T09:02:00",
        duration: 2660,
        maxDepth: 20,
        notes: "Turtle on the way up",
        tags: ["wreck"],
        weight: 4,
      },
    ])
    const preview = storePreview(db, xml, now)
    applyImport(db, preview.id, proposed(preview), now)
    merge(db, "dive-first", "dive-second")
    const row = db
      .prepare(
        "SELECT duration, max_depth AS maxDepth, notes, weight FROM dives WHERE id = 'dive-first'"
      )
      .get() as Record<string, unknown>
    expect(row).toEqual({
      duration: 2400,
      maxDepth: 32.7,
      notes: "Potato bass\n\nTurtle on the way up",
      weight: 4,
    })
    expect(
      all(
        db,
        "SELECT tag FROM dive_tags WHERE dive_id = 'dive-first' ORDER BY tag"
      )
    ).toEqual([{ tag: "drift" }, { tag: "wreck" }])
    // The computer's figures for the whole dive sit beside the hand ones.
    expect(
      all(
        db,
        "SELECT field, source, computer_value AS value FROM field_meta WHERE dive_id = 'dive-first' AND field IN ('duration', 'maxDepth', 'weight') ORDER BY field"
      )
    ).toEqual([
      { field: "duration", source: "hand", value: 5160 },
      { field: "maxDepth", source: "hand", value: 32.66 },
      { field: "weight", source: "hand", value: null },
    ])
  })

  it("never refills a value cleared by hand, nor keeps half a reading", () => {
    const { db, ids } = imported()
    const [into, from] = ids
    // The earlier dive's computer weight cleared by hand, which keeps the
    // reading on an empty hand row; the later dive has a weight of its own.
    db.prepare(
      "INSERT INTO field_meta (dive_id, field, source, computer_value, dismissed) VALUES (?, 'weight', 'hand', 6, 0)"
    ).run(into)
    editDive(db, from, { fields: { weight: 4 } })
    // A hand average beside the first half's reading, and a second half
    // whose export gives no average, so the joined dive has none.
    editDive(db, into, { fields: { averageDepth: 15 } })
    const fragment = one(
      db,
      "SELECT fragment FROM import_raw WHERE dive_id = ?",
      from
    ) as string
    db.prepare("UPDATE import_raw SET fragment = ? WHERE dive_id = ?").run(
      fragment.replace(/<averagedepth>[^<]*<\/averagedepth>/, ""),
      from
    )
    merge(db, into, from)
    expect(
      db
        .prepare(
          "SELECT weight, average_depth AS averageDepth FROM dives WHERE id = ?"
        )
        .get(into)
    ).toEqual({ weight: null, averageDepth: 15 })
    expect(
      all(
        db,
        "SELECT field, source, computer_value AS value FROM field_meta WHERE dive_id = ? AND field IN ('averageDepth', 'weight') ORDER BY field",
        into
      )
    ).toEqual([
      { field: "averageDepth", source: "hand", value: null },
      { field: "weight", source: "hand", value: 6 },
    ])
  })

  it("measures the gap from the earlier dive's samples, not its figures", () => {
    const { db, ids } = imported()
    const [into, from] = ids
    // As a dive brought back from Shylog's own export holds a hand duration
    // longer than the watch's half.
    const fragment = one(
      db,
      "SELECT fragment FROM import_raw WHERE dive_id = ?",
      into
    ) as string
    db.prepare("UPDATE import_raw SET fragment = ? WHERE dive_id = ?").run(
      fragment.replace(/<diveduration>2500</, "<diveduration>3500<"),
      into
    )
    merge(db, into, from)
    expect(one(db, "SELECT count(*) FROM dives WHERE id = ?", from)).toBe(0)
  })

  it("refuses dives that aren't one after the other, or far apart", () => {
    const { db, ids } = imported()
    expect(() => mergeDives(db, ids[0], ids[2])).toThrow(
      "Only a dive and the one after it merge"
    )
    // Dive 65 starts two hours after dive 64 ends.
    expect(() => mergeDives(db, ids[1], ids[2])).toThrow("within 30 minutes")
    expect(() => mergeDives(db, ids[1], ids[0])).toThrow(
      "Only a dive and the one after it merge"
    )
  })

  it("refuses dives with no computer dive, or on another computer", () => {
    const { db, ids } = imported()
    db.prepare(
      "UPDATE dives SET computer_model = 'Suunto Zoop Novo' WHERE id = ?"
    ).run(ids[1])
    expect(() => mergeDives(db, ids[0], ids[1])).toThrow(
      "different dive computers"
    )
    const hand = testDb()
    logByHand(hand, [
      {
        id: "dive-a",
        startTime: "2026-07-22T08:12:00",
        duration: 2500,
        maxDepth: 30,
      },
      {
        id: "dive-b",
        startTime: "2026-07-22T09:02:00",
        duration: 2600,
        maxDepth: 20,
      },
    ])
    expect(() => mergeDives(hand, "dive-a", "dive-b")).toThrow(
      "dive computer's profile"
    )
  })
})
