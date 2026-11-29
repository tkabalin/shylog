import { act } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import type { Dive } from "@/data/db"
import type { SyncState } from "@/data/sync-status"
import { render, testDive } from "@/dive/form/testing"

import { useUnsyncedShown } from "./unsynced-banner"

let state: SyncState = "syncing"
vi.mock("@/data/sync-status", () => ({
  useSyncStatus: () => ({ state }),
}))

beforeEach(() => {
  state = "syncing"
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

function Probe({ dive }: { dive: Dive }) {
  return <p>{useUnsyncedShown(dive) ? "shown" : "hidden"}</p>
}

const draft = testDive({ id: "dive-a", draft: true })
const uploaded = testDive({ id: "dive-a" })

test("a draft that is syncing shows only once the upload outlasts a second", () => {
  const { container } = render(<Probe dive={draft} />)
  act(() => vi.advanceTimersByTime(999))
  expect(container.textContent).toBe("hidden")
  act(() => vi.advanceTimersByTime(1))
  expect(container.textContent).toBe("shown")
})

test("a draft that uploads within the grace period never shows", () => {
  const { container, rerender } = render(<Probe dive={draft} />)
  act(() => vi.advanceTimersByTime(300))
  rerender(<Probe dive={uploaded} />)
  act(() => vi.advanceTimersByTime(2000))
  expect(container.textContent).toBe("hidden")
})

test("a draft that won't upload soon shows at once", () => {
  state = "offline"
  expect(render(<Probe dive={draft} />).container.textContent).toBe("shown")
  state = "syncing"
  const refused = testDive({ id: "dive-b", draft: true, rejected: "Bad" })
  expect(render(<Probe dive={refused} />).container.textContent).toBe("shown")
})

test("once shown it stays when syncing starts, until the dive uploads", () => {
  state = "offline"
  const { container, rerender } = render(<Probe dive={draft} />)
  state = "syncing"
  rerender(<Probe dive={draft} />)
  expect(container.textContent).toBe("shown")
  rerender(<Probe dive={uploaded} />)
  expect(container.textContent).toBe("hidden")
})
