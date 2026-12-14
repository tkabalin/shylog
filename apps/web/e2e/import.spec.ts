import { readFileSync } from "node:fs"
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test"

import { deleteDive, discardPending, getLog, test, uploadDive } from "./api"
import { still } from "./ui"

// The D4i fixture moved ten years on, and further on each retry and
// repeat (CI retries twice), so the seeded log (2019 to 2026) has nothing
// on its days and no earlier attempt's fingerprints match, as a deleted
// dive's keep blocking. Its 20 July has three scuba dives.
const fixture = readFileSync(
  new URL("../../../fixtures/subsurface/d4i-2026-10-12.uddf", import.meta.url),
  "utf8"
)
const moved = (years: number) =>
  fixture.replace(
    /<datetime>(\d{4})/g,
    (_, year: string) => `<datetime>${Number(year) + years}`
  )

// The years the moved file's dives are in.
const fileYears = (years: number) =>
  [
    ...new Set([...fixture.matchAll(/<datetime>(\d{4})/g)].map((m) => m[1])),
  ].map((year) => Number(year) + years)

// An outcome line in the review sheet or on Done, by its words.
const outcome = (scope: Page | Locator, text: string | RegExp) =>
  scope.getByRole("listitem").filter({ hasText: text })

// Everything the test logged or imported, by its moved years, and any
// preview it left waiting.
async function undo(request: APIRequestContext, years: number[]) {
  const log = await getLog(request)
  for (const dive of log.dives)
    if (
      !dive.deletedAt &&
      years.some((year) => dive.startTime.startsWith(String(year)))
    )
      await deleteDive(request, dive.id)
  await discardPending(request)
}

test("imports an export against hand-logged dives, end to end @writes", async ({
  page,
  restore,
}, testInfo) => {
  test.slow()
  const years = 10 + testInfo.retry + 3 * testInfo.repeatEachIndex
  const year = 2026 + years
  restore((request) => undo(request, fileYears(years)))

  // Three hand-logged dives on the moved 20 July, one a metre deeper than
  // the computer recorded, so the review lists it as differing.
  const site = (await getLog(page.request)).sites[0].id
  const day = `${year}-07-20`
  for (const [n, time, duration, maxDepth] of [
    [1, "08:05:00", 2160, 33.6],
    [2, "09:57:00", 3660, 16.2],
    [3, "12:00:00", 3540, 14.1],
  ] as const)
    await uploadDive(page.request, `dive-import-${year}-${n}`, {
      startTime: `${day}T${time}`,
      duration,
      maxDepth,
      siteId: site,
    })

  await page.goto("/")
  // Leaving a screen while its code still loads makes WebKit reload it.
  await expect(page.getByRole("heading", { name: "Log" })).toBeAttached()
  await page.goto("/import")
  await expect(page.getByText("Import a Subsurface file")).toBeVisible()
  await page.locator('input[type="file"]').setInputFiles({
    name: "d4i.uddf",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(moved(years)),
  })
  // The review opens as a sheet over Import ("1 dive ready" when one is).
  const sheet = page.getByRole("dialog", { name: /dives? ready$/ })
  await expect(sheet).toBeVisible()
  await expect(page).toHaveURL(/\/import$/)
  await expect(outcome(sheet, "dives you logged")).toHaveText(
    "3 add to dives you logged"
  )
  await expect(outcome(sheet, "new dive")).toHaveText("39 new dives")
  // 26 freedives and 4 dives under five minutes.
  await expect(outcome(sheet, "left out")).toHaveText("30 left out")
  // The 08:05 dive's depth and the 12:00 dive's start time, a minute off.
  await expect(sheet.getByText("2 dives differ from the D4i")).toBeVisible()
  // Counted per figure, not named by site.
  await expect(
    sheet.getByText("Start time on 1 dive, max depth on 1")
  ).toBeVisible()

  // Shifting the day's clock by an hour unpairs its dives; its reset pairs
  // them again.
  await sheet.getByRole("button", { name: "More" }).click()
  await page.getByRole("button", { name: "Adjust the D4i clock" }).click()
  const clock = page.getByRole("dialog", { name: "D4i clock" })
  await still(clock)
  await expect(clock.getByRole("status")).toHaveText(
    "3 of 3 logged dives paired"
  )
  for (let i = 0; i < 4; i++)
    await clock.getByRole("button", { name: "Forward 15 minutes" }).click()
  await expect(clock.getByRole("status")).toHaveText(
    "0 of 3 logged dives paired"
  )
  await clock.getByRole("button", { name: "Done" }).click()
  await expect(outcome(sheet, "new dive")).toHaveText("42 new dives")
  await expect(outcome(sheet, "dives you logged")).toHaveCount(0)
  await sheet.getByRole("button", { name: "More" }).click()
  await page.getByRole("button", { name: "Adjust the D4i clock" }).click()
  await still(clock)
  await clock.getByRole("button", { name: "Reset" }).click()
  await expect(clock.getByRole("status")).toHaveText(
    "3 of 3 logged dives paired"
  )
  await clock.getByRole("button", { name: "Done" }).click()
  await expect(outcome(sheet, "new dive")).toHaveText("39 new dives")

  // Every dive runs new dives newest first, as the Log does.
  await sheet.getByText("See every dive").click()
  await expect(page).toHaveURL(/\/import\/review$/)
  // Titled by their day and time, as the D4i names no site.
  const newRows = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "New dives" }) })
    .locator('a[href*="/import/review/computer/"]')
  // evaluateAll doesn't wait, so first the rows.
  await expect(newRows.first()).toBeVisible()
  const newYears = await newRows.evaluateAll((rows) =>
    rows.map((row) => Number(/ (\d{4}) · /.exec(row.textContent!)![1]))
  )
  expect(newYears).toEqual(newYears.toSorted((a, b) => b - a))
  expect(newYears[0]).toBeGreaterThan(newYears.at(-1)!)

  // One pairing changed to Don't import from its page; Done and back each
  // step out one level, to the sheet still open.
  await page
    .getByRole("link")
    .filter({ hasText: `Jul ${year} · 12:00` })
    .click()
  await expect(page).toHaveURL(/\/import\/review\/computer\//)
  await page.getByRole("button", { name: "Other choices" }).click()
  await page.getByRole("radio", { name: /Don’t import/ }).click()
  await page.getByRole("button", { name: "Done" }).click()
  await expect(page).toHaveURL(/\/import\/review$/)

  // One freedive included.
  await page
    .getByRole("button", { name: /^Include the freedive/ })
    .first()
    .click()
  await page.goBack()
  await expect(page).toHaveURL(/\/import$/)
  await expect(sheet).toBeVisible()
  await expect(outcome(sheet, "dives you logged")).toHaveText(
    "2 add to dives you logged"
  )
  await expect(outcome(sheet, "new dive")).toHaveText("40 new dives")
  await expect(outcome(sheet, "not imported")).toHaveText("1 not imported")

  await sheet.getByRole("button", { name: "Import 42 dives" }).click()
  await expect(page).toHaveURL(/\/import\/done$/)
  await expect(outcome(page, "paired with")).toHaveText(
    "2 paired with your dives"
  )
  // The included freedive counts as new.
  await expect(outcome(page, "added as")).toHaveText("40 added as new dives")
  await expect(outcome(page, /^\d+ left out$/)).toHaveText("29 left out")
  await expect(outcome(page, "kept your figures")).toContainText(
    "1 kept your figures"
  )
  await expect(outcome(page, "already imported")).toHaveCount(0)

  // Back from Done leaves the import, never reaching the review.
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  // WebKit is still loading the Log behind the URL change.
  await expect(page.getByRole("heading", { name: "Log" })).toBeAttached()

  // The Import screen shows the last import, and the same file again is
  // all imported, but for the dive not imported, which pairs again.
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Import" })
    .click()
  await expect(
    page.getByText(/^Last import .* · 2 paired · 40 new$/)
  ).toBeVisible()
  await page.locator('input[type="file"]').setInputFiles({
    name: "d4i.uddf",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(moved(years)),
  })
  await expect(sheet).toBeVisible()
  await expect(outcome(sheet, "already imported")).toHaveText(
    "71 already imported"
  )
  await expect(outcome(sheet, "dive you logged")).toHaveText(
    "1 adds to a dive you logged"
  )
  await expect(outcome(sheet, "new dive")).toHaveCount(0)
})

test("takes the figures the review chose from the computer, dive by dive @writes", async ({
  page,
  restore,
}, testInfo) => {
  test.slow()
  // Its own years, so it never meets the other tests' fingerprints.
  const years = 200 + testInfo.retry + 3 * testInfo.repeatEachIndex
  const year = 2026 + years
  restore((request) => undo(request, fileYears(years)))

  // Two of the moved 20 July's dives logged a metre deeper than the
  // computer recorded, the second five minutes short too.
  const site = (await getLog(page.request)).sites[0].id
  const day = `${year}-07-20`
  for (const [n, time, duration, maxDepth] of [
    [1, "08:05:00", 2160, 33.6],
    [2, "09:57:00", 3360, 17.2],
  ] as const)
    await uploadDive(page.request, `dive-adopt-${year}-${n}`, {
      startTime: `${day}T${time}`,
      duration,
      maxDepth,
      siteId: site,
    })

  await page.goto("/")
  // Leaving a screen while its code still loads makes WebKit reload it.
  await expect(page.getByRole("heading", { name: "Log" })).toBeAttached()
  await page.goto("/import")
  await page.locator('input[type="file"]').setInputFiles({
    name: "d4i.uddf",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(moved(years)),
  })
  const sheet = page.getByRole("dialog", { name: /dives ready$/ })
  await expect(sheet.getByText("2 dives differ from the D4i")).toBeVisible()

  // Max depth from the computer on both dives; the first dive's alone
  // then put back, so only the second takes it. The duration stays.
  await sheet.getByText("Choose each").click()
  await expect(page).toHaveURL(/\/import\/review\/figures$/)
  const depthCard = page.getByRole("region", { name: "Max depth" })
  await expect(depthCard).toContainText("2 dives")
  await depthCard.getByRole("button", { name: "D4i", exact: true }).click()
  await depthCard.getByRole("button", { name: "Each dive" }).click()
  await depthCard.getByRole("button", { name: "Yours, 33.6 m" }).click()
  await expect(depthCard).toContainText("1 of 2 from the D4i")
  await page.goBack()
  await expect(page).toHaveURL(/\/import$/)
  // Neither side lit, the sheet says how the figures split.
  await expect(sheet.getByText(/^1 of \d+ figures from the D4i$/)).toBeVisible()

  await sheet.getByRole("button", { name: /^Import \d+ dives$/ }).click()
  await expect(page).toHaveURL(/\/import\/done$/)
  await expect(outcome(page, "kept your figures")).toContainText(
    "2 kept your figures"
  )
  // The second dive's depth, taken from the D4i.
  await expect(outcome(page, "took the D4i’s figures")).toContainText(
    "1 took the D4i’s figures"
  )
  const log = await getLog(page.request)
  const dive = (n: number) =>
    log.dives.find((found) => found.id === `dive-adopt-${year}-${n}`)!
  expect(dive(1).maxDepth).toBe(33.6)
  expect(dive(2).maxDepth).toBeLessThan(17)
  expect(dive(2).duration).toBe(3360)
})

test.describe("at desktop width", () => {
  test.use({ viewport: { width: 1024, height: 768 } })

  test("reviews in a dialog, a breadcrumbed list behind it, and discards from its menu @writes", async ({
    page,
    restore,
  }, testInfo) => {
    // Its own years, so it never meets the phone test's fingerprints.
    const years = 100 + testInfo.retry + 3 * testInfo.repeatEachIndex
    restore((request) => undo(request, fileYears(years)))
    await page.goto("/import")
    await page.locator('input[type="file"]').setInputFiles({
      name: "d4i.uddf",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(moved(years)),
    })
    const sheet = page.getByRole("dialog", { name: /dives ready$/ })
    await expect(sheet).toBeVisible()

    await sheet.getByText("See every dive").click()
    const crumbs = page.getByRole("navigation", { name: "breadcrumb" })
    await expect(crumbs).toContainText("Every dive")
    // Hovering a dive darkens its row.
    const link = page.locator('a[href*="/import/review/computer/"]').first()
    await link.hover()
    await expect(link).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    // A dive's page has Done in its bar, with no bar at the foot.
    await link.click()
    await expect(crumbs).toContainText("D4i dive")
    const done = page.getByRole("button", { name: "Done" })
    await expect(done).toHaveCount(1)
    await done.click()
    await expect(crumbs).toContainText("Every dive")

    // The clock sheet is a dialog with the day as a Select.
    // Text buttons show the hand with a mouse, as links do.
    const adjust = page.getByRole("button", { name: "Adjust the D4i clock" })
    await expect(adjust).toHaveCSS("cursor", "pointer")
    await adjust.click()
    const clock = page.getByRole("dialog", { name: "D4i clock" })
    await expect(clock).toBeVisible()
    await expect(clock.getByRole("combobox", { name: /^Day/ })).toBeVisible()
    await clock.getByRole("button", { name: "Done" }).click()

    await page.goBack()
    await expect(sheet).toBeVisible()
    await sheet.getByRole("button", { name: "More" }).click()
    await page.getByRole("button", { name: "Discard import" }).click()
    const confirm = page.getByRole("alertdialog", {
      name: "Discard this import?",
    })
    await confirm.getByRole("button", { name: "Discard import" }).click()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByText(/dives ready$/)).toHaveCount(0)
  })
})
