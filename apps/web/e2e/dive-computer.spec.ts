import { expect, type APIRequestContext } from "@playwright/test"

import { deleteDive, discardPending, getLog, test } from "./api"

// The stack's dctool is a stand-in playing back the D4i's raw fixtures,
// moved a further ten years on from 2526 with each download, so every run
// finds new dives clear of the seeded log.

test("downloads from the dive computer through the review @writes", async ({
  page,
  restore,
}) => {
  test.slow()
  const origin = new URL(test.info().project.use.baseURL!).origin
  const headers = { "X-Shylog": "1", Origin: origin }
  // Starts with no remembered watch, and leaves none, nor its dives. A
  // timed-out attempt's download may still hold the cable, which answers
  // Forget busy until it ends.
  const forget = (request: APIRequestContext) =>
    expect
      .poll(
        async () =>
          (await request.delete("/api/dive-computer", { headers })).status(),
        { timeout: 30_000 }
      )
      .toBe(204)
  await forget(page.request)
  restore(async (request) => {
    await forget(request)
    for (const dive of (await getLog(request)).dives)
      if (!dive.deletedAt && dive.startTime >= "2500")
        await deleteDive(request, dive.id)
    // A failed attempt's review, which would greet the retry on Import.
    await discardPending(request)
  })

  await page.goto("/")
  // Leaving a screen while its code still loads makes WebKit reload it,
  // so each step waits for the screen it lands on.
  await expect(page.getByRole("heading", { name: "Log" })).toBeAttached()
  await page.goto("/import")
  // No watch remembered yet, so it isn't named.
  await expect(page.getByText("Download from your dive computer")).toBeVisible()
  await page.getByRole("button", { name: "Download dives" }).click()
  // The bar shows how much of the watch has been read.
  await expect(
    page.getByRole("progressbar", { name: /^Reading your / })
  ).toHaveAttribute("aria-valuenow", /^\d+$/)

  // The stand-in reads 69 dives at 30 ms each, then parses each in a process
  // of its own, which takes a loaded CI runner past the 5 s default.
  const sheet = page.getByRole("dialog", { name: /dives ready$/ })
  await expect(sheet).toBeVisible({ timeout: 30_000 })
  await expect(page).toHaveURL(/\/import$/)
  const importDives = sheet.getByRole("button", { name: /^Import \d+ dives$/ })
  await expect(importDives).toBeVisible()
  // The sheet adds no history entry, so back leaves Import.
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("heading", { name: "Log" })).toBeAttached()
  // Import shows the waiting review's peek, and the download is hidden.
  await page.goto("/import")
  await expect(
    page.getByRole("button", { name: "Download dives" })
  ).toHaveCount(0)
  // A file chosen now asks before it replaces the waiting review.
  await page.locator('input[type="file"]').setInputFiles({
    name: "other.uddf",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("<uddf/>"),
  })
  const replace = page.getByRole("alertdialog", {
    name: "Replace the waiting import?",
  })
  await replace.getByRole("button", { name: "Keep it" }).click()
  await expect(replace).toHaveCount(0)
  await page.getByRole("button", { name: "Review" }).click()
  await importDives.click()
  await expect(page).toHaveURL(/\/import\/done$/)
  await expect(
    page.getByRole("heading", { name: "Import complete" })
  ).toBeAttached()

  // The watch is remembered now, with when it was last downloaded.
  await page.goto("/import")
  await expect(page.getByText("Download from your D4i")).toBeVisible()
  await expect(page.getByText(/^Last downloaded /)).toBeVisible()
  await page.goto("/you")
  await expect(page.getByText(/^Last downloaded /)).toBeVisible()
  await page.getByRole("button", { name: /Suunto D4i/ }).click()
  await page.getByRole("button", { name: "Forget", exact: true }).click()
  await expect(page.getByText("Suunto D4i")).toHaveCount(0)
})
