import { expect, type Locator, type Page } from "@playwright/test"

import { diveId, fixtureStart, getLog, patchDive, test } from "./api"
import { still } from "./ui"

test("saves a dive without its depth as a draft, then adds it to a logged dive @writes", async ({
  page,
  restore,
}) => {
  const notes = `E2E draft ${Date.now()}`
  const day = fixtureStart[66].slice(0, 10)
  const target = await diveId(page.request, 66)
  const before = (await getLog(page.request)).dives.find(
    (dive) => dive.id === target
  )!
  restore((request) =>
    patchDive(request, target, {
      notes: before.notes,
      startPressure: before.startPressure,
    })
  )

  await page.goto("/")
  await page.getByRole("link", { name: "Log a dive" }).click()
  await page.locator("#field-date").fill(day)
  await page.locator("#field-startPressure").fill("200")
  await page.getByLabel("General").fill(notes)
  // Only what the computer can give is missing, so Save says what it does.
  await page.getByRole("button", { name: "Save draft", exact: true }).click()

  // Back on the Log, the draft leads it.
  await expect(page).toHaveURL(/\/$/)
  const card = page.getByRole("link", { name: /^Draft/ })
  await expect(card).toContainText("Sat 8 Aug")

  // Opened again, it is the form on what was saved; Cancel goes back.
  await card.click()
  await expect(page.getByRole("heading", { name: "Draft" })).toBeVisible()
  await expect(page.getByLabel("General")).toHaveValue(notes)
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(page).toHaveURL(/\/$/)

  // Added to the day's dive, its values are laid over the dive's form,
  // which takes the draft's place in history.
  await card.click()
  await page.getByRole("button", { name: "Add to a dive" }).click()
  const choose = page.getByRole("dialog")
  await still(choose)
  await choose.getByRole("button", { name: /^10:04/ }).click()
  await expect(page).toHaveURL(new RegExp(`/dive/${target}/edit\\?draft=`))
  await expect(page.getByLabel("General")).toHaveValue(notes)
  await expect(page.locator("#field-startPressure")).toHaveValue("200")
  // By id: the closing sheet's depth icons are labelled Max depth too.
  await expect(page.locator("#field-maxDepth")).not.toHaveValue("")

  await page.getByRole("button", { name: "Save", exact: true }).click()
  // Saving shows the dive with what the draft held, one back from the Log,
  // which no longer has the draft.
  await expect(page).toHaveURL(new RegExp(`/dive/${target}$`))
  await expect(page.getByText(notes)).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("link", { name: /^Draft/ })).toHaveCount(0)
  const saved = (await getLog(page.request)).dives.find(
    (dive) => dive.id === target
  )
  expect(saved?.notes).toContain(notes)
  expect(saved?.startPressure).toBe(200)
})

// A draft of notes alone, saved from the Log, which it then leads. The
// Log's way to a new dive is the floating button on a phone and the
// header's New dive on a desktop.
async function saveDraft(page: Page, notes: string, open = "Log a dive") {
  await page.goto("/")
  await page.getByRole("link", { name: open, exact: true }).click()
  await page.getByLabel("General").fill(notes)
  await page.getByRole("button", { name: "Save draft", exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  const card = page.getByRole("link", { name: /^Draft/ })
  await expect(card).toContainText(notes)
  return card
}

// A finger's drag along the card, from near its trailing edge.
async function swipe(page: Page, card: Locator, by: number) {
  const box = (await card.boundingBox())!
  const y = box.y + box.height / 2
  const x = box.x + box.width - 20
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - by, y, { steps: 12 })
  await page.mouse.up()
}

test("swipes a draft open to show Delete, and away with an Undo", async ({
  page,
}) => {
  const card = await saveDraft(page, `E2E swipe ${Date.now()}`)
  const left = async () => (await card.boundingBox())!.x
  const rest = await left()

  // A short swipe opens it, and a tap on the card closes it again rather
  // than opening the draft.
  await swipe(page, card, 90)
  await expect.poll(left).toBeLessThan(rest - 80)
  await card.click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(left).toBe(rest)

  // A long one deletes it, which Undo takes back.
  await swipe(page, card, 300)
  await expect(card).toHaveCount(0)
  await page.getByRole("button", { name: "Undo" }).click()
  await expect(card).toBeVisible()
})

test.describe("at desktop width", () => {
  test.use({ viewport: { width: 1024, height: 768 } })

  test("deletes a draft from its card's trash button, with an Undo", async ({
    page,
  }) => {
    const card = await saveDraft(page, `E2E trash ${Date.now()}`, "New dive")
    await card.hover()
    await page.getByRole("button", { name: "Delete draft" }).click()
    await expect(card).toHaveCount(0)
    await page.getByRole("button", { name: "Undo" }).click()
    await expect(card).toBeVisible()
  })
})
