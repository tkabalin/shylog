import { describe, expect, it } from "vitest"

import { pages } from "./share"

// Sections as the share copy lays them out: 24 px apart.
const blocks = (...heights: number[]) => {
  let top = 20
  return heights.map((height) => {
    const block = { top, bottom: top + height }
    top += height + 24
    return block
  })
}

describe("pages", () => {
  it("keeps a page that fits as one image", () => {
    expect(pages(blocks(100, 60, 300), 52, 780)).toEqual([[0, 2]])
  })

  it("starts a new image at the section that would go past the limit", () => {
    // Header, headline and profile fit; Figures would make it 824 tall.
    expect(pages(blocks(110, 60, 410, 120, 60, 230), 52, 780)).toEqual([
      [0, 2],
      [3, 5],
    ])
  })

  it("counts the padding against the limit", () => {
    // 20 to 744, and 52 of padding: 776 tall.
    expect(pages(blocks(400, 300), 52, 776)).toEqual([[0, 1]])
    expect(pages(blocks(400, 300), 52, 775)).toEqual([
      [0, 0],
      [1, 1],
    ])
  })

  it("gives a section taller than the limit an image of its own", () => {
    expect(pages(blocks(100, 900, 100), 52, 780)).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ])
  })
})
