import { readFileSync } from "node:fs"
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test"

import { deleteDive, discardPending, getLog, test, uploadDive } from "./api"
import { still } from "./ui"

// The split fixture: dive 63 and dive 64 eight minutes after it, as the
// halves of one dive the watch split, then dive 65. Moved years on, and
// further on each retry and repeat, so the seeded log has nothing on its
// day and no earlier attempt's fingerprints match.
const fixture = readFileSync(
  new URL("../../../fixtures/synthetic/split.uddf", import.meta.url),
  "utf8"
)
const moved = (year: number) =>
  fixture.replaceAll("<datetime>2026-", `<datetime>${year}-`)
const yearFor = (
  base: number,
  info: { retry: number; repeatEachIndex: number }
) => base + info.retry + 3 * info.repeatEachIndex

async function undo(request: APIRequestContext, year: number) {
  const log = await getLog(request)
  for (const dive of log.dives)
    if (!dive.deletedAt && dive.startTime.startsWith(String(year)))
      await deleteDive(request, dive.id)
  await discardPending(request)
}

// One outcome line on the review sheet.
const outcome = (scope: Locator, text: string) =>
  scope.getByRole("listitem").filter({ hasText: text })

async function upload(page: Page, year: number) {
  await page.goto("/")
  // Leaving a screen while its code still loads makes WebKit reload it.
  await expect(page.getByRole("heading", { name: "Log" })).toBeAttached()
  await page.goto("/import")
  await expect(page.getByText("Import a Subsurface file")).toBeVisible()
  await page.locator('input[type="file"]').setInputFiles({
    name: "split.uddf",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(moved(year)),
  })
  // The review opens as a sheet over Import.
  const sheet = page.getByRole("dialog", { name: /dives ready$/ })
  await expect(sheet).toBeVisible()
  return sheet
}

test("joins the halves of a split dive to the dive logged by hand @writes", async ({
  page,
  restore,
}, testInfo) => {
  test.slow()
  const year = yearFor(2050, testInfo)
  restore((request) => undo(request, year))
  const site = (await getLog(page.request)).sites[0].id
  const id = `dive-split-${year}`
  await uploadDive(page.request, id, {
    startTime: `${year}-07-22T08:12:00`,
    duration: 5160,
    maxDepth: 32.7,
    siteId: site,
  })

  const sheet = await upload(page, year)
  // Both halves pair with the one dive; dive 65 is new.
  await expect(outcome(sheet, "dive you logged")).toHaveText(
    "1 adds to a dive you logged"
  )
  await expect(outcome(sheet, "new dive")).toHaveText("1 new dive")
  await sheet.getByText("See every dive").click()
  await expect(page).toHaveURL(/\/import\/review$/)
  // The part's page says how they join, and compares them as one.
  await page
    .getByRole("link")
    .filter({ hasText: "split this dive in two" })
    .click()
  await expect(page).toHaveURL(/\/import\/review\/computer\//)
  await expect(
    page.getByText(
      "Joined with the 09:02 D4i dive, 8 min at the surface between"
    )
  ).toBeVisible()
  // Paired alone, the other half is added as a new dive instead.
  await page.getByRole("button", { name: "Other choices" }).click()
  await page.getByRole("radio", { name: /Pair this part alone/ }).click()
  await expect(page.getByText(/Joined with the 09:02/)).toHaveCount(0)
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(/\/import$/)
  await expect(outcome(sheet, "new dive")).toHaveText("2 new dives")
  // The other half's own page joins it back.
  await sheet.getByText("See every dive").click()
  await page.getByRole("link").filter({ hasText: "09:02" }).click()
  await page.getByRole("button", { name: "Other choices" }).click()
  await page.getByRole("radio", { name: /^Pair with/ }).click()
  // Said under Goes with and on the chosen row alike.
  await expect(
    page
      .getByText("Joined with the 08:12 D4i dive, 8 min at the surface between")
      .first()
  ).toBeVisible()
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(/\/import$/)
  await expect(outcome(sheet, "new dive")).toHaveText("1 new dive")

  await sheet.getByRole("button", { name: "Import 2 dives" }).click()
  await expect(page).toHaveURL(/\/import\/done$/)
  const log = await getLog(page.request)
  expect(
    log.dives.filter((dive) => dive.startTime.startsWith(String(year)))
  ).toHaveLength(2)
  const dive = log.dives.find((one) => one.id === id)!
  // The time at the surface is left out, but for a second each way.
  expect(dive.sampleDuration).toBeGreaterThan(5160)
  expect(dive.sampleDuration).toBeLessThan(5200)
})

test("merges a dive with the next one, its second half @writes", async ({
  page,
  restore,
}, testInfo) => {
  test.slow()
  const year = yearFor(2060, testInfo)
  restore((request) => undo(request, year))
  const review = await upload(page, year)
  await expect(outcome(review, "dive you logged")).toHaveCount(0)
  await expect(outcome(review, "new dive")).toHaveText("3 new dives")
  await review.getByRole("button", { name: "Import 3 dives" }).click()
  await expect(page).toHaveURL(/\/import\/done$/)

  const first = (await getLog(page.request)).dives
    .filter((dive) => dive.startTime.startsWith(`${year}-07-22T08`))
    .at(0)!
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Log" })).toBeAttached()
  await page.goto(`/dive/${first.id}`)
  await page.getByRole("button", { name: "Merge with next dive" }).click()
  const sheet = page.getByRole("alertdialog")
  await still(sheet)
  await expect(sheet).toContainText("leaves your log")
  await sheet.getByRole("button", { name: "Merge dives" }).click()
  await expect(sheet).toBeHidden()
  // Still on the dive, now the whole of it, and no history entry added.
  await expect(page).toHaveURL(new RegExp(`/dive/${first.id}$`))
  await expect(
    page.getByRole("button", { name: "Merge with next dive" })
  ).toHaveCount(0)
  const dives = (await getLog(page.request)).dives.filter((dive) =>
    dive.startTime.startsWith(String(year))
  )
  expect(dives).toHaveLength(2)
  expect(dives.find((dive) => dive.id === first.id)!.duration).toBe(5160)
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
})
