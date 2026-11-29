import { domToBlob } from "modern-screenshot"

const frame = () => new Promise((done) => requestAnimationFrame(done))
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

// The profile's code and samples load after the first paint, so with the
// profile in, the image waits for its chart (or the note that it failed),
// then for the chart's 150 ms fade-in. Ten seconds bounds a load that hangs.
export async function drawn(node: HTMLElement, profile: boolean) {
  await document.fonts.ready
  if (profile) {
    const end = performance.now() + 10_000
    while (
      !node.querySelector(".recharts-surface, [role=status]") &&
      performance.now() < end
    )
      await frame()
    await wait(200)
  }
  await frame()
}

// One at a time, as each sets and clears the attribute on <html>.
let queue: Promise<unknown> = Promise.resolve()

// The node as a PNG at a phone's density whatever the screen, so every
// image is as sharp. index.css swaps the cards' ring for an outline under
// data-capturing, which WebKit draws whole.
export function capture(node: HTMLElement, name: string): Promise<File> {
  const run = queue.then(async () => {
    const root = document.documentElement
    root.dataset.capturing = ""
    try {
      const blob = await domToBlob(node, {
        scale: 3,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        type: "image/png",
      })
      return new File([blob], name, { type: "image/png" })
    } finally {
      delete root.dataset.capturing
    }
  })
  queue = run.catch(() => {})
  return run
}
