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
  // The month axis's labels, in order, then the amount axis's, in thousands of dollars.
  await expect(chart(page).getByRole("application")).toContainText(
    "JanFebMarAprMayJunJulAugSepOctNovDec$-2k$0k$2k$4k$6k"
  )
  await expect(page.getByRole("combobox", { name: "Month" })).toHaveText(
    "December 2026"
  )
  await expect(
    page.getByRole("region", { name: "December 2026" })
  ).toBeVisible()
})

/** The fill opacity one of a month's columns is drawn at. */
function opacityOf(
  page: Page,
  month: string,
  series: "money in" | "money out" = "money out"
) {
  return chart(page)
    .getByLabel(`${month}, ${series}`, { exact: true })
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
  await expect.poll(() => opacityOf(page, "December 2026")).toBe("0.35")
  await expect
    .poll(() => opacityOf(page, "December 2026", "money in"))
    .toBe("0.35")
})

/** The colour a theme variable resolves to, as the browser computes colours. */
function colourOf(page: Page, variable: string) {
  return page.evaluate((name) => {
    const probe = document.createElement("span")
    probe.style.color = `var(${name})`
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, variable)
}

test("the chart draws money in and money out in their own colours, over horizontal grid lines and no axis lines", async ({
  page,
}) => {
  // Given the screen on December
  await page.goto("/")
  const plot = chart(page).getByRole("application")

  // When the chart is drawn
  const fillOf = (label: string) =>
    plot
      .getByLabel(label, { exact: true })
      .evaluate((column) => getComputedStyle(column).fill)

  // Then each series has its colour, and only the amounts get grid lines
  // Polled: a column Recharts is still animating in has no computed fill yet.
  await expect
    .poll(() => fillOf("December 2026, money in"))
    .toBe(await colourOf(page, "--money-in"))
  await expect
    .poll(() => fillOf("December 2026, money out"))
    .toBe(await colourOf(page, "--money-out"))
  await expect(
    plot.locator(".recharts-cartesian-grid-horizontal line").first()
  ).toBeAttached()
  await expect(
    plot.locator(".recharts-cartesian-grid-vertical line")
  ).toHaveCount(0)
  await expect(plot.locator(".recharts-cartesian-axis-line")).toHaveCount(0)
  await expect(plot.locator(".recharts-cartesian-axis-tick-line")).toHaveCount(
    0
  )
})

test("figures take their direction's colour, a zero is muted, and the cards' figures are the large ones", async ({
  page,
}) => {
  // Given the screen on December
  await page.goto("/")
  const december = page.getByRole("region", { name: "December 2026" })
  const style = (figure: ReturnType<Page["getByText"]>) =>
    figure.evaluate((span) => {
      const { color, fontSize, fontWeight } = getComputedStyle(span)
      return { color, fontSize, fontWeight }
    })

  // When its figures and a purchase show
  const moneyIn = december
    .getByRole("group", { name: "Money in" })
    .getByText("+5,020.00")
  const moneyOut = december
    .getByRole("group", { name: "Money out" })
    .getByText("−573.45")
  const groceries = page
    .getByRole("table", { name: "December 2026's transactions" })
    .getByText("−123.45")

  // Then money in and out have their colours, the cards' at the large step and the table's at the figure step
  expect(await style(moneyIn)).toEqual({
    color: await colourOf(page, "--money-in"),
    fontSize: "28px",
    fontWeight: "600",
  })
  expect(await style(moneyOut)).toEqual({
    color: await colourOf(page, "--money-out"),
    fontSize: "28px",
    fontWeight: "600",
  })
  expect(await style(groceries)).toEqual({
    color: await colourOf(page, "--money-out"),
    fontSize: "14px",
    fontWeight: "500",
  })

  // And October's zeros are muted
  await page.getByRole("combobox", { name: "Month" }).click()
  await page.getByRole("option", { name: "October 2026" }).click()
  const zero = page
    .getByRole("region", { name: "October 2026" })
    .getByRole("group", { name: "Money in" })
    .getByText("0.00")
  expect((await style(zero)).color).toBe(
    await colourOf(page, "--muted-foreground")
  )
})

test("an Import's transactions show in the figures and the table without a reload", async ({
  page,
  network,
}) => {
  // Given a backend that adds three December rows to Everyday when a file is imported
  network.use(...moneyThatGrowsOnImport())
  await page.goto("/")
  const table = page.getByRole("table", {
    name: "December 2026's transactions",
  })
  await expect(table.getByRole("row")).toHaveCount(5)

  // When the user imports a file into Everyday from the screen and closes the dialog
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByLabel("CommBank CSV file").setInputFiles({
    name: "statement.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      '"Transaction Date","Description","Amount","Balance"\n'
    ),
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
    await expect(figures.getByRole("group", { name })).toHaveText(`${name}0.00`)
  }
  await expect(
    page
      .getByRole("table", { name: "October 2026's transactions" })
      .getByRole("row")
  ).toHaveCount(1)
})
