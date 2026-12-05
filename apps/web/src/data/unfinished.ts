import type { DiveId } from "@shylog/core"
import { useSyncExternalStore } from "react"
import { liveQuery } from "dexie"

import { emptyValues, usedEntities, type FormValues } from "@/dive/form/values"

import {
  queue as defaultQueue,
  type QueueDb,
  type UnfinishedRow,
} from "./drafts"
import { loadLog } from "./log"

// A dive saved without its required fields, for the dive computer to fill
// later. The app calls it a draft, but a draft in the code is a new dive
// waiting to upload; this one stays on the phone until finished or added.
export interface Unfinished {
  // The dive id it becomes when finished in the form.
  id: DiveId
  createdAt: string
  updatedAt: string
  // The form as it was saved, and as it opened, so what the diver typed or
  // changed is known apart from the new-dive defaults.
  values: FormValues
  blank: FormValues
}

export async function saveUnfinished(
  id: DiveId,
  values: FormValues,
  blank: FormValues,
  db: QueueDb = defaultQueue
) {
  let made = values.created.length > 0
  await db.transaction("rw", db.unfinished, async () => {
    const now = new Date().toISOString()
    const was = await db.unfinished.get(id)
    if (was && (was.values as FormValues).created.length) made = true
    // What it picked that another draft created goes with it, so deleting
    // that draft, or finishing it without them, can't leave this one short.
    const others = (await db.unfinished.toArray())
      .filter((row) => row.id !== id)
      .flatMap((row) => (row.values as FormValues).created)
      .filter((entity) => !values.created.some((own) => own.id === entity.id))
    const carried = usedEntities(values, others).filter(
      (entity, i, all) => all.findIndex((one) => one.id === entity.id) === i
    )
    await db.unfinished.put({
      id,
      createdAt: was?.createdAt ?? now,
      updatedAt: now,
      values: carried.length
        ? { ...values, created: [...values.created, ...carried] }
        : values,
      // Kept from the first save, as later visits open on the saved values.
      blank: was?.blank ?? blank,
    })
  })
  if (db === defaultQueue) await refreshUnfinished()
  // The log offers the entities it creates to other dives' forms.
  if (db === defaultQueue && made) await loadLog()
}

// As stored, with any field the form has gained since filled in empty, as
// the values are the form's own and a later app may add to them.
function read(row: UnfinishedRow): Unfinished {
  const stored = row as Unfinished
  const fill = (values: FormValues) => ({
    ...emptyValues(values.date),
    ...values,
  })
  return { ...stored, values: fill(stored.values), blank: fill(stored.blank) }
}

export async function readUnfinished(id: string, db = defaultQueue) {
  const row = await db.unfinished.get(id)
  return row && read(row)
}

// Not inside a transaction: the Log's list is read again once it's gone.
// Returns it as stored, for an Undo to put back.
export async function deleteUnfinished(id: string, db = defaultQueue) {
  const was = await db.unfinished.get(id)
  await db.unfinished.delete(id)
  if (db === defaultQueue) {
    await refreshUnfinished()
    if ((was?.values as FormValues | undefined)?.created.length) await loadLog()
  }
  return was
}

// A draft deleted from the Log back as it was, with the form left open on
// it, as the Undo after a swipe.
export async function restoreUnfinished(
  row: UnfinishedRow,
  form: unknown,
  db = defaultQueue
) {
  await db.transaction("rw", db.unfinished, db.forms, async () => {
    await db.unfinished.put(row)
    if (form !== undefined) await db.forms.put({ key: row.id, values: form })
  })
  if (db !== defaultQueue) return
  await refreshUnfinished()
  if ((row.values as FormValues).created.length) await loadLog()
}

// Newest first, as the Log lists dives. Watched from the first screen that
// asks, for the rest of the visit, and read again straight after each save
// or delete, so the screen that opens next draws them in its first frame.
const listening = new Set<() => void>()
let latest: Unfinished[] | undefined
let watching = false

// By the dive's date and time, as the Log orders dives; one with no time
// yet, or of the same time, by when it was written.
const newest = async () =>
  (await defaultQueue.unfinished.orderBy("createdAt").reverse().toArray())
    .map(read)
    .sort((a, b) =>
      `${b.values.date}T${b.values.time}`.localeCompare(
        `${a.values.date}T${a.values.time}`
      )
    )

function set(rows: Unfinished[]) {
  latest = rows
  for (const each of listening) each()
}

export async function refreshUnfinished() {
  set(await newest())
}

function subscribe(listener: () => void) {
  listening.add(listener)
  if (!watching) {
    watching = true
    liveQuery(newest).subscribe({
      next: set,
      // A browser that refuses IndexedDB can't have saved any.
      error: () => {
        watching = false
        set([])
      },
    })
  }
  return () => {
    listening.delete(listener)
  }
}

export const useUnfinished = () => useSyncExternalStore(subscribe, () => latest)
