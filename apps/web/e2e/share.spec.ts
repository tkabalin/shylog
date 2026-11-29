import { expect } from "@playwright/test"

import { diveId, test } from "./api"

const preview = "The dive as it will be shared"

test("shares fixture dive 63 as an image, personal details left out", async ({
  page,
  request,
}) => {
  // What the share sheet would be handed.
  await page.addInitScript(() => {
    const shared: { name: string; type: string; size: number }[] = []
    Object.assign(window, { shared })
    navigator.canShare = () => true
    navigator.share = async (data) => {
      for (const file of data?.files ?? [])
        shared.push({ name: file.name, type: file.type, size: file.size })
    }
  })
  await page.goto(`/dive/${await diveId(request, 63)}`)
  await page.getByRole("button", { name: "Share" }).click()

  const sheet = page.getByRole("dialog", { name: "Share dive" })
  // Short enough with personal details and the profile left out to be
  // one image.
  await expect(sheet.getByAltText(preview, { exact: true })).toBeVisible({
    timeout: 15_000,
  })
  // The copy the image is drawn from: never the number, and by default
  // neither the gas nor the profile. It's aria-hidden, which getByRole
  // skips, so the title is found by its tag.
  const copy = page.locator("[data-share-copy]")
  await expect(copy.locator("h1")).toHaveText("Sodwana")
  await expect(copy.getByText("Dive 33")).toHaveCount(0)
  await expect(copy.getByText("Cylinder and gas")).toHaveCount(0)
  await expect(copy.getByText("Max PO₂")).toHaveCount(0)
  // The Dive section's type and tags go with the trip and weight.
  const diveSection = copy.locator("h2", { hasText: /^Dive$/ })
  await expect(diveSection).toHaveCount(0)
  await expect(copy.getByText("Profile", { exact: true })).toHaveCount(0)

  await sheet.getByLabel("Leave out personal details").uncheck()
  await sheet.getByLabel("Leave out the profile").uncheck()
  await expect(copy.getByText("Cylinder and gas")).toBeVisible()
  await expect(diveSection).toBeVisible()
  await expect(copy.getByText("Profile", { exact: true })).toBeVisible()
  // A picture can't be scrubbed, so no crosshair or its readings.
  await expect(copy.locator("[data-slot=crosshair]").first()).toBeHidden()
  await expect(copy.locator("[data-slot=readout]")).toBeHidden()
  await expect(copy.getByText("Dive 33")).toHaveCount(0)

  // With everything in, the page is too tall for one image that WhatsApp
  // wouldn't shrink, so it's cut in two between sections.
  const share = sheet.getByRole("button", { name: "Share" })
  await expect(share).toBeEnabled({ timeout: 15_000 })
  await expect(sheet.getByAltText(`${preview}, image 2 of 2`)).toBeVisible()
  await share.click()
  await expect(sheet).toBeHidden()
  const shared = await page.evaluate(
    () => (window as unknown as { shared: { type: string }[] }).shared
  )
  expect(shared).toEqual([
    expect.objectContaining({
      name: "dive-2026-07-22-1.png",
      type: "image/png",
    }),
    expect.objectContaining({
      name: "dive-2026-07-22-2.png",
      type: "image/png",
    }),
  ])
})

test.describe("at desktop width", () => {
  test.use({ viewport: { width: 1024, height: 768 } })

  test("saves the image as a download", async ({ page, request }) => {
    await page.goto(`/dive/${await diveId(request, 63)}`)
    await page.getByRole("button", { name: "Share" }).click()
    const dialog = page.getByRole("dialog", { name: "Share dive" })
    const save = dialog.getByRole("button", { name: "Save image" })
    await expect(save).toBeEnabled({ timeout: 15_000 })
    const download = page.waitForEvent("download")
    await save.click()
    expect((await download).suggestedFilename()).toBe("dive-2026-07-22.png")
    await expect(dialog).toBeHidden()
  })
})
