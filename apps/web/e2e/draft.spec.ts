import { expect } from "@playwright/test"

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
  await page.getByLabel("Start", { exact: true }).fill("200")
  await page.getByLabel("General").fill(notes)
  // Only what the computer can give is missing, so Save says what it does.
  await page.getByRole("button", { name: "Save draft", exact: true }).click()

  // The first time, it asks.
  const ask = page.getByRole("dialog")
  await still(ask)
  await expect(ask).toContainText("Save as a draft?")
  await ask.getByRole("button", { name: "Save draft" }).click()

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
  await expect(page.getByLabel("Start", { exact: true })).toHaveValue("200")
  await expect(page.getByLabel("Max depth")).not.toHaveValue("")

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
