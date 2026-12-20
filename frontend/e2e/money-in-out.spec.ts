import type { Page } from "@playwright/test"

import { moneyThatGrowsOnImport } from "../test/mocks/handlers/money-in-out"
import { expect, test } from "./support/network"

// A zone ahead of UTC, so the user's local day and UTC's differ around midnight.
test.use({ timezoneId: "Australia/Sydney" })

test.beforeEach(async ({ page }) => {
  // 1 December 2026, 01:30 in Sydney: still 30 November in UTC.
  await page.clock.setFixedTime(new Date("2026-11-30T14:30:00Z"))
})

/** The "Last 12 months" chart card. */
function chart(page: Page) {
  return page.getByRole("region", { name: "Last 12 months" })
}

test("the chart's 12 months end with the user's local month, not UTC's", async ({
  page,
}) => {
  // Given it is 1 December in Sydney and still 30 November in UTC
  // When the user opens the app
  await page.goto("/")

  // Then the chart runs January to December 2026, and December is the month shown
  // The month axis's labels, in order, before the amount axis's.
  await expect(chart(page).getByRole("application")).toContainText(
    "JanFebMarAprMayJunJulAugSepOctNovDec$"
  )
  await expect(page.getByRole("combobox", { name: "Month" })).toHaveText(
    "December 2026"
  )
  await expect(
    page.getByRole("region", { name: "December 2026" })
  ).toBeVisible()
})

/** The fill opacity a month's money-out column is drawn at. */
function opacityOf(page: Page, month: string) {
  return chart(page)
    .getByLabel(`${month}, money out`)
    .evaluate((bar) => getComputedStyle(bar).fillOpacity)
}

test("clicking a month's column selects it: drawn solid, the others faded, and the figures show it", async ({
  page,
}) => {
  // Given the screen on December
  await page.goto("/")
  await expect(
    page.getByRole("region", { name: "December 2026" })
  ).toBeVisible()

  // When the user clicks November's column
  const plot = (await chart(page).getByRole("application").boundingBox())!
  const tick = (await chart(page)
    .getByText("Nov", { exact: true })
    .boundingBox())!
  // As a pointer does: over the column first, which shows its tooltip, then the click.
  const [x, y] = [tick.x + tick.width / 2, plot.y + plot.height / 3]
  await page.mouse.move(x, y)
  await expect(chart(page).getByText("November 2026")).toBeVisible()
  await page.mouse.click(x, y)

  // Then November is selected, solid, and December faded
  await expect(
    page.getByRole("region", { name: "November 2026" })
  ).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Month" })).toHaveText(
    "November 2026"
  )
  await expect.poll(() => opacityOf(page, "November 2026")).toBe("1")
  await expect
    .poll(async () => Number(await opacityOf(page, "December 2026")))
    .toBeLessThan(0.5)
})

test("an Import's transactions show in the figures and the table without a reload", async ({
  page,
  network,
}) => {
  // Given a backend that adds three December rows to Everyday when a file is imported
  network.use(...moneyThatGrowsOnImport())
  await page.goto("/")
  const table = page.getByRole("table", { name: "December 2026's transactions" })
  await expect(table.getByRole("row")).toHaveCount(5)

  // When the user imports a file into Everyday from the screen and closes the dialog
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByLabel("CommBank CSV file").setInputFiles({
    name: "statement.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('"Transaction Date","Description","Amount","Balance"\n'),
  })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "Everyday" }).click()
  await dialog.getByRole("button", { name: "Import", exact: true }).click()
  await expect(dialog.getByRole("status", { name: "Imported" })).toBeVisible()
  await page.keyboard.press("Escape")

  // Then December's Money out and the table include the new rows
  await expect(
    page
      .getByRole("region", { name: "December 2026" })
      .getByRole("group", { name: "Money out" })
  ).toHaveText(/−589\.95/)
  await expect(table.getByRole("row")).toHaveCount(8)
})

test("a month with no transactions shows zero figures and an empty table", async ({
  page,
}) => {
  // Given October 2026 has no transactions
  await page.goto("/")

  // When the user chooses it
  await page.getByRole("combobox", { name: "Month" }).click()
  await page.getByRole("option", { name: "October 2026" }).click()

  // Then its figures are zero and its table lists nothing
  const figures = page.getByRole("region", { name: "October 2026" })
  for (const name of ["Money in", "Money out", "Net"]) {
    await expect(figures.getByRole("group", { name })).toHaveText(
      `${name}0.00`
    )
  }
  await expect(
    page
      .getByRole("table", { name: "October 2026's transactions" })
      .getByRole("row")
  ).toHaveCount(1)
})
