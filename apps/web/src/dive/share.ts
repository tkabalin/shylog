import { domToCanvas } from "modern-screenshot"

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

// WhatsApp's standard quality fits a picture into 1600 px, so a tall dive
// arrived about 490 px wide. No image is taller than twice its width, which
// leaves each at least 800 px wide there.
const tallest = 2

interface Block {
  top: number
  bottom: number
}

// The page's sections, in order, as runs that each fit one image with the
// page's padding round it; a section taller than that is an image alone.
export function pages(blocks: Block[], pad: number, max: number) {
  const runs: [first: number, last: number][] = []
  blocks.forEach((block, i) => {
    const run = runs.at(-1)
    if (run && block.bottom - blocks[run[0]]!.top + pad <= max) run[1] = i
    else runs.push([i, i])
  })
  return runs
}

const blob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) =>
    canvas.toBlob(
      (b) => (b ? done(b) : fail(new Error("No image"))),
      "image/png"
    )
  )

// One at a time, as each sets and clears the attribute on <html>.
let queue: Promise<unknown> = Promise.resolve()

// The node as PNGs at a phone's density whatever the screen, so every image
// is as sharp, cut between sections as pages() says. index.css swaps the
// cards' ring for an outline under data-capturing, which WebKit draws whole.
export function capture(node: HTMLElement, name: string): Promise<File[]> {
  const run = queue.then(async () => {
    const root = document.documentElement
    const background = getComputedStyle(document.body).backgroundColor
    const scale = 3
    root.dataset.capturing = ""
    let whole: HTMLCanvasElement
    try {
      whole = await domToCanvas(node, {
        scale,
        backgroundColor: background,
      })
    } finally {
      delete root.dataset.capturing
    }

    const box = node.getBoundingClientRect()
    const style = getComputedStyle(node)
    const padTop = parseFloat(style.paddingTop)
    const pad = padTop + parseFloat(style.paddingBottom)
    const blocks = [...node.children]
      .map((child) => child.getBoundingClientRect())
      .filter((rect) => rect.height > 0)
      .map((rect) => ({
        top: rect.top - box.top,
        bottom: rect.bottom - box.top,
      }))
    const runs = pages(blocks, pad, box.width * tallest)
    if (runs.length < 2)
      return [new File([await blob(whole)], name, { type: "image/png" })]

    const stem = name.replace(/\.png$/, "")
    return Promise.all(
      runs.map(async ([first, last], i) => {
        const top = blocks[first]!.top * scale
        const height = (blocks[last]!.bottom - blocks[first]!.top) * scale
        const page = document.createElement("canvas")
        page.width = whole.width
        page.height = Math.round(height + pad * scale)
        const draw = page.getContext("2d")!
        draw.fillStyle = background
        draw.fillRect(0, 0, page.width, page.height)
        draw.drawImage(
          whole,
          0,
          top,
          whole.width,
          height,
          0,
          padTop * scale,
          whole.width,
          height
        )
        return new File([await blob(page)], `${stem}-${i + 1}.png`, {
          type: "image/png",
        })
      })
    )
  })
  queue = run.catch(() => {})
  return run
}
