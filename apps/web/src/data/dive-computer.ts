import { useSyncExternalStore } from "react"
import type { ImportPreview } from "@shylog/core"

import { apiClient } from "@/api/client"

import { unreachable } from "./edits"
import { reasonIn, send } from "./upload"

// The watch on the home server's cable (see Downloading from the dive
// computer in the spec): whether this instance downloads at all, the watch
// it remembers, and how a download went.

export interface Remembered {
  model: string
  lastDownloadAt: string | null
}

// Why a download failed, as the server says, so the screen can
// show each its own way.
export type Failure =
  | "noCable"
  | "noWatch"
  | "stopped"
  | "failed"
  | "busy"
  | "unsupported"
  | "other"
  | "unreachable"

export class ComputerError extends Error {
  readonly reason: Failure

  constructor(reason: Failure, message: string) {
    super(message)
    this.reason = reason
  }
}

// Where a download is, kept here rather than on Import, so leaving the
// screen mid-read and coming back finds it still running.
export type DownloadStep =
  | { kind: "idle" }
  | { kind: "downloading"; readAll: boolean }
  | { kind: "nothingNew" }
  | { kind: "failed"; error: ComputerError }

interface State {
  enabled: boolean
  computer: Remembered | null
  step: DownloadStep
}

const idle: DownloadStep = { kind: "idle" }

// The last answer is kept on the phone, so Import lays out its card from
// the first frame, rather than moving Choose file when it arrives, and
// shows it greyed with no signal.
const storageKey = "shylog-dive-computer"

function stored(): State {
  try {
    const found = JSON.parse(
      localStorage.getItem(storageKey) ?? "null"
    ) as Omit<State, "step"> | null
    if (found) return { ...found, step: idle }
  } catch {
    // Storage turned off: the card waits for the server.
  }
  return { enabled: false, computer: null, step: idle }
}

let state: State = stored()
const listeners = new Set<() => void>()

function set(next: State) {
  state = next
  try {
    const { enabled, computer } = next
    localStorage.setItem(storageKey, JSON.stringify({ enabled, computer }))
  } catch {
    // As above.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useDiveComputer = () =>
  useSyncExternalStore(subscribe, () => state)

async function failure(res: Response | undefined) {
  if (!res) return new ComputerError("unreachable", unreachable)
  const body = (await res.json().catch(() => undefined)) as
    { reason?: Failure } | undefined
  // A refusal with no reason of its own is another watch.
  const reason = body?.reason ?? (res.status === 409 ? "other" : "failed")
  return new ComputerError(
    reason,
    reasonIn(body) ?? `Something went wrong (${res.status})`
  )
}

// `GET /api/dive-computer`, at launch and on opening Import or You.
export async function loadDiveComputer(fetch?: typeof globalThis.fetch) {
  const res = await send(() => apiClient(fetch).api["dive-computer"].$get())
  if (!res?.ok) return
  set({ ...state, ...((await res.json()) as Omit<State, "step">) })
}

// `GET /api/dive-computer/progress`: how much of the watch the running
// download has read, 0 to 1, or null before and after the read itself.
export async function computerProgress(fetch?: typeof globalThis.fetch) {
  const res = await send(() =>
    apiClient(fetch).api["dive-computer"].progress.$get()
  )
  if (!res?.ok) return null
  return ((await res.json()) as { progress: number | null }).progress
}

// `POST /api/dive-computer/download`: the review's preview, or null when
// the watch has nothing new. The first download remembers the watch.
export async function downloadFromComputer(
  readAll: boolean,
  fetch?: typeof globalThis.fetch
) {
  const res = await send(() =>
    apiClient(fetch).api["dive-computer"].download.$post({ json: { readAll } })
  )
  if (!res?.ok) {
    // The watch may have been remembered before the download broke off.
    if (res) await loadDiveComputer(fetch)
    throw await failure(res)
  }
  const { preview } = (await res.json()) as { preview: ImportPreview | null }
  // Loaded here, as launch loads this module and the review's isn't needed.
  // The preview is stored either way, so a chunk that fails to load leaves
  // the review to fetch it rather than calling the download failed.
  if (preview)
    await import("./import")
      .then(({ startReview }) => startReview(preview))
      .catch(() => {})
  await loadDiveComputer(fetch)
  return preview
}

// Download dives, one at a time: the step says how it went.
export async function downloadDives(readAll: boolean) {
  if (state.step.kind === "downloading") return
  set({ ...state, step: { kind: "downloading", readAll } })
  try {
    const preview = await downloadFromComputer(readAll)
    set({ ...state, step: preview ? idle : { kind: "nothingNew" } })
  } catch (error) {
    set({ ...state, step: { kind: "failed", error: error as ComputerError } })
  }
}

// A new review from a file: an earlier download's No new dives or failure
// no longer stands over it, nor over Import once it is done.
export function settleDownload() {
  if (state.step.kind !== "idle" && state.step.kind !== "downloading")
    set({ ...state, step: idle })
}

// `DELETE /api/dive-computer`, for a new watch.
export async function forgetComputer(fetch?: typeof globalThis.fetch) {
  const res = await send(() => apiClient(fetch).api["dive-computer"].$delete())
  if (!res?.ok) throw await failure(res)
  set({ ...state, computer: null })
}
