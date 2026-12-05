import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SwipeToDelete } from "./swipe-delete"

vi.mock("sonner", () => ({ toast: vi.fn() }))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot>
let box: HTMLElement
let row: HTMLElement
let clicks: ReturnType<typeof vi.fn<() => void>>

beforeEach(() => {
  // Reduced motion, so the row lands where it settles in the same task.
  window.matchMedia = vi.fn(() => ({ matches: true })) as never
  Element.prototype.setPointerCapture = vi.fn()
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
})

async function show(onDelete = vi.fn(async () => {})) {
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  clicks = vi.fn<() => void>()
  await act(async () =>
    root.render(
      <SwipeToDelete onDelete={onDelete}>
        <a href="#draft" onClick={clicks}>
          Draft
        </a>
      </SwipeToDelete>
    )
  )
  box = host.firstElementChild as HTMLElement
  row = box.lastElementChild as HTMLElement
  Object.defineProperty(box, "offsetWidth", { value: 360 })
  return onDelete
}

const pointer = (type: string, x: number, y = 100) =>
  act(async () => {
    box.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType: "touch",
        clientX: x,
        clientY: y,
      })
    )
  })

async function swipe(to: number, y = 100) {
  await pointer("pointerdown", 340)
  await pointer("pointermove", 320, y === 100 ? 100 : 100 + (y - 100) / 2)
  await pointer("pointermove", to, y)
  await pointer("pointerup", to, y)
}

const offset = () => row.style.transform

describe("swipe to delete", () => {
  it("deletes once swiped most of the way across", async () => {
    const onDelete = await show()
    await swipe(60)
    expect(onDelete).toHaveBeenCalledOnce()
  })

  it("opens on a short swipe, and a tap then closes it without opening the row", async () => {
    const onDelete = await show()
    await swipe(240)
    expect(offset()).toBe("translateX(-88px)")
    expect(onDelete).not.toHaveBeenCalled()

    await act(async () =>
      row
        .querySelector("a")!
        .dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true })
        )
    )
    expect(clicks).not.toHaveBeenCalled()
    expect(offset()).toBe("")
  })

  it("leaves an up or down move to the page's scroll", async () => {
    const onDelete = await show()
    await swipe(300, 300)
    expect(offset()).toBe("")
    expect(onDelete).not.toHaveBeenCalled()
  })

  it("comes back, saying why, when the delete fails", async () => {
    await show(vi.fn().mockRejectedValue(new Error("Storage is full")))
    await swipe(60)
    expect(offset()).toBe("")
    expect(box.style.height).toBe("")
    expect(toast).toHaveBeenCalledWith("Storage is full")
  })
})
