import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Dexie } from "dexie"

import { emptyValues } from "@/dive/form/values"

import { QueueDb, type NewEntity } from "./drafts"
import { readForm } from "./autosave"
import {
  deleteUnfinished,
  readUnfinished,
  restoreUnfinished,
  saveUnfinished,
} from "./unfinished"

let queue: QueueDb
beforeEach(() => {
  queue = new QueueDb(`test-queue-${crypto.randomUUID()}`)
})
afterEach(async () => {
  vi.useRealTimers()
  await queue.delete()
})

const blank = emptyValues("2026-12-06")

describe("unfinished dives", () => {
  it("keeps when it was first saved, and the form it first opened as", async () => {
    vi.useFakeTimers({
      now: new Date("2026-12-06T10:00:00Z"),
      toFake: ["Date"],
    })
    await saveUnfinished("dive-a", { ...blank, surge: "mild" }, blank, queue)
    vi.setSystemTime(new Date("2026-12-06T18:00:00Z"))
    // A later visit opens on the saved values, so its own blank is those.
    const later = { ...blank, surge: "mild" as const }
    await saveUnfinished("dive-a", { ...later, notes: "Kelp" }, later, queue)

    expect(await readUnfinished("dive-a", queue)).toMatchObject({
      createdAt: "2026-12-06T10:00:00.000Z",
      updatedAt: "2026-12-06T18:00:00.000Z",
      values: { surge: "mild", notes: "Kelp" },
      blank: { surge: null },
    })
  })

  it("reads one saved before the form gained a field", async () => {
    const older: Partial<typeof blank> = { ...blank }
    delete older.notes
    await queue.unfinished.put({
      id: "dive-a",
      createdAt: "2026-12-06T10:00:00.000Z",
      updatedAt: "2026-12-06T10:00:00.000Z",
      values: { ...older, surge: "mild" },
      blank: older,
    })
    expect(await readUnfinished("dive-a", queue)).toMatchObject({
      values: { notes: "", surge: "mild" },
      blank: { notes: "" },
    })
  })

  it("keeps a site another draft made, so deleting that one leaves it", async () => {
    const site: NewEntity = {
      kind: "site",
      id: "site-new",
      fields: { name: "Pyramid Rock", countryCode: "ZA" },
    }
    await saveUnfinished("dive-a", { ...blank, created: [site] }, blank, queue)
    await saveUnfinished("dive-b", { ...blank, siteId: site.id }, blank, queue)
    await deleteUnfinished("dive-a", queue)
    expect((await readUnfinished("dive-b", queue))?.values.created).toEqual([
      site,
    ])
  })

  it("deletes one", async () => {
    await saveUnfinished("dive-a", blank, blank, queue)
    await deleteUnfinished("dive-a", queue)
    expect(await readUnfinished("dive-a", queue)).toBeUndefined()
  })

  it("puts one deleted back as it was, with the form left open on it", async () => {
    vi.useFakeTimers({
      now: new Date("2026-12-06T10:00:00Z"),
      toFake: ["Date"],
    })
    await saveUnfinished("dive-a", { ...blank, notes: "Kelp" }, blank, queue)
    const was = (await deleteUnfinished("dive-a", queue))!
    vi.setSystemTime(new Date("2026-12-06T18:00:00Z"))
    await restoreUnfinished(was, { typed: "Kelp forest" }, queue)

    expect(await readUnfinished("dive-a", queue)).toMatchObject({
      createdAt: "2026-12-06T10:00:00.000Z",
      updatedAt: "2026-12-06T10:00:00.000Z",
      values: { notes: "Kelp" },
    })
    expect(await readForm("dive-a", queue)).toEqual({ typed: "Kelp forest" })
  })
})

describe("the queue's second version", () => {
  it("opens a phone's first-version queue with its drafts kept", async () => {
    const name = `test-queue-${crypto.randomUUID()}`
    const old = new Dexie(name)
    old.version(1).stores({
      drafts: "id, createdAt",
      ops: "opId, diveId",
      meta: "key",
      forms: "key",
    })
    await old.table("drafts").add({ id: "dive-old", createdAt: "x" })
    old.close()

    const upgraded = new QueueDb(name)
    expect(await upgraded.drafts.get("dive-old")).toMatchObject({
      createdAt: "x",
    })
    await saveUnfinished("dive-a", blank, blank, upgraded)
    expect(await upgraded.unfinished.count()).toBe(1)
    await upgraded.delete()
  })
})
