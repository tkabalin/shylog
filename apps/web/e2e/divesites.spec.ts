import { expect, test } from "@playwright/test"

import { aFrame, byBoat, drawn, sites } from "./explore"

// Cape Town Dive Sites, the public dive site map: Explore alone at the
// address's root, built as it's deployed, with no server behind it.

test.describe("a first visit to the public dive site map @divesites", () => {
  test("welcomes a phone's first visit, once", async ({ page }) => {
    await page.goto("/")
    const welcome = page.getByRole("dialog", { name: "Cape Town dive sites" })
    await expect(
      welcome.getByRole("link", { name: "Thomas Kabalin" })
    ).toHaveAttribute("href", "https://thomaskabalin.com")
    await welcome.getByRole("button", { name: "Explore the map" }).click()
    await expect(welcome).toHaveCount(0)
    await page.reload()
    await drawn(page)
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })

  test("welcomes a desktop's first visit in a dialog", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/")
    const welcome = page.getByRole("dialog", { name: "Cape Town dive sites" })
    await expect(welcome.getByText("Filter by depth")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(welcome).toHaveCount(0)
    await page.reload()
    await drawn(page)
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })

  test("opens a link to a site with no welcome in front", async ({ page }) => {
    await page.goto(`/?site=${aFrame.id}`)
    await expect(
      page.getByRole("dialog").getByRole("heading", { name: aFrame.name })
    ).toBeVisible()
    await expect(
      page.getByRole("dialog", { name: "Cape Town dive sites" })
    ).toHaveCount(0)
  })
})

test.describe("the public dive site map @divesites", () => {
  // As a visitor who has seen the welcome.
  test.beforeEach(({ page }) =>
    page.addInitScript(() => localStorage.setItem("divesites-welcomed", "1"))
  )

  test("draws the map with nothing of the app's server", async ({ page }) => {
    const asked: string[] = []
    page.on("request", (request) => asked.push(new URL(request.url()).pathname))
    await page.goto("/")
    // Shown only once the land has drawn, from the tile files.
    await drawn(page)
    await expect(page).toHaveTitle("Cape Town Dive Sites")
    expect(
      asked.filter((path) => path.startsWith("/api") || /\.pmtiles$/.test(path))
    ).toEqual([])
  })

  test("opens a site from a link to the root", async ({ page }) => {
    await page.goto(`/?site=${aFrame.id}`)
    await expect(
      page.getByRole("dialog").getByRole("heading", { name: aFrame.name })
    ).toBeVisible()
    await expect(page).toHaveURL(`/?site=${aFrame.id}`)
  })

  test("keeps the filters at the root as the list opens and closes", async ({
    page,
  }) => {
    await page.goto("/?access=boat")
    await drawn(page)
    const boat = sites.filter(byBoat).length
    await page.getByRole("button", { name: `List of ${boat} sites` }).click()
    await expect(
      page.getByRole("region", { name: "Cape Town dive sites" })
    ).toBeVisible()
    await expect(page).toHaveURL("/?access=boat&view=list")
    // The list is a screen a level deeper, which Back closes.
    await page.goBack()
    await expect(page).toHaveURL("/?access=boat")
  })

  test.describe("at desktop width", () => {
    test.use({ viewport: { width: 1280, height: 800 } })

    test("opens a site's card, its crumb back to the list at the root", async ({
      page,
    }) => {
      await page.goto(`/?site=${aFrame.id}`)
      const map = await drawn(page)
      // Over the map's left side, with no sidebar beside it.
      const card = page.getByRole("region", { name: aFrame.name })
      expect((await card.boundingBox())!.x).toBeCloseTo(map.x + 12, 0)
      expect(map.x).toBe(0)
      await card.getByRole("link", { name: "Dive sites" }).click()
      await expect(page).toHaveURL("/")
      await expect(card).toHaveCount(0)
      // The list's card, folded until opened, says where the sites are.
      const list = page.getByRole("region", { name: "Cape Town dive sites" })
      await expect(
        list.getByRole("heading", { name: "Cape Town dive sites" })
      ).toBeVisible()
      await expect(
        list.getByRole("button", { name: "Show the list" })
      ).toHaveAttribute("aria-expanded", "false")
      // Its maker under the heading.
      await expect(
        list.getByRole("link", { name: "Thomas Kabalin" })
      ).toHaveAttribute("href", "https://thomaskabalin.com")
    })
  })

  test("keeps every site's name in the page as a link", async ({ page }) => {
    await page.goto("/")
    await drawn(page)
    const index = page.getByRole("navigation", { name: "Every dive site" })
    await expect(index.getByRole("link")).toHaveCount(sites.length)
    // A site on a shared page, whose id holds a slash, opens from its link.
    const shared = sites.find(({ id }) => id.includes("/"))!
    const link = index.getByRole("link", { name: shared.name, exact: true })
    const href = (await link.getAttribute("href"))!
    // In a tab of its own: WebKit drops a load the map's router interrupts
    // by replacing the old page's address, which failed this now and then.
    const opened = await page.context().newPage()
    await opened.goto(href)
    await expect(
      opened.getByRole("dialog").getByRole("heading", { name: shared.name })
    ).toBeVisible()
  })

  test("gives search engines its sitemap and name", async ({
    page,
    request,
  }) => {
    const robots = await (await request.get("/robots.txt")).text()
    expect(robots).toContain(
      "Sitemap: https://divesites.thomaskabalin.com/sitemap.xml"
    )
    const sitemap = await (await request.get("/sitemap.xml")).text()
    expect(sitemap).toContain("<loc>https://divesites.thomaskabalin.com/</loc>")
    await page.goto("/")
    const data = await page
      .locator('script[type="application/ld+json"]')
      .textContent()
    expect(JSON.parse(data!)).toMatchObject({
      "@type": "WebSite",
      name: "Cape Town Dive Sites",
    })
  })

  test("names its maker in the credit and Sources", async ({ page }) => {
    await page.goto("/")
    await drawn(page)
    // The credit is open until the map is first dragged.
    await expect(
      page
        .locator(".maplibregl-ctrl-attrib")
        .getByRole("link", { name: "Thomas Kabalin" })
    ).toBeVisible()
    await page.getByRole("button", { name: "Map options" }).click()
    const options = page.getByRole("dialog")
    await expect(
      options.getByRole("link", { name: "Thomas Kabalin" })
    ).toHaveAttribute("href", "https://thomaskabalin.com")
    await expect(options.getByRole("link", { name: "Shylog" })).toHaveAttribute(
      "href",
      "https://github.com/tkabalin/shylog"
    )
  })

  // No You tab here, so the theme is chosen in Map options, and kept.
  test("switches the theme from Map options, and keeps it", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await drawn(page)
    const html = page.locator("html")
    await expect(html).toHaveClass(/\blight\b/)
    await page.getByRole("button", { name: "Map options" }).click()
    const appearance = page
      .getByRole("dialog")
      .getByRole("group", { name: "Appearance" })
    await expect(
      appearance.getByRole("button", { name: "System" })
    ).toHaveAttribute("aria-pressed", "true")
    await appearance.getByRole("button", { name: "Dark" }).click()
    await expect(html).toHaveClass(/\bdark\b/)
    await page.reload()
    await drawn(page)
    await expect(html).toHaveClass(/\bdark\b/)
  })
})
