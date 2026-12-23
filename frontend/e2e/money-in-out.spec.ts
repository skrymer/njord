import type { Page } from "@playwright/test"

import {
  handleMoneyInOut,
  handleMonthTransactions,
} from "@/api/generated/msw.gen"

import { everyday } from "../test/mocks/handlers/accounts"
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

test("a screen left open past midnight into a new month moves on to it", async ({
  page,
}) => {
  // Given the screen open at 23:59 on 31 December 2026 in Sydney
  await page.clock.install({ time: new Date("2026-12-31T12:59:00Z") })
  await page.goto("/")
  const month = page.getByRole("combobox", { name: "Month" })
  await expect(month).toHaveText("December 2026")

  // When two minutes pass, into 1 January 2027
  await page.clock.runFor(120_000)

  // Then the screen shows January 2027, the 12 months' last
  await expect(month).toHaveText("January 2027")
})

test("a screen left open across two month-ends moves on at each", async ({
  page,
}) => {
  // Given the screen open at 23:59 on 31 January 2027 in Sydney
  await page.clock.install({ time: new Date("2027-01-31T12:59:00Z") })
  await page.goto("/")
  const month = page.getByRole("combobox", { name: "Month" })
  await expect(month).toHaveText("January 2027")

  // When midnight passes into February, and later into March
  await page.clock.runFor(120_000)
  await expect(month).toHaveText("February 2027")
  await page.clock.fastForward(28 * 24 * 60 * 60_000)

  // Then the screen has moved on to March 2027 too
  await expect(month).toHaveText("March 2027")
})

test("a screen left open while the computer sleeps past midnight moves on soon after it wakes", async ({
  page,
}) => {
  // Given the screen open at noon on 31 December 2026 in Sydney
  await page.clock.install({ time: new Date("2026-12-31T01:00:00Z") })
  await page.goto("/")
  const month = page.getByRole("combobox", { name: "Month" })
  await expect(month).toHaveText("December 2026")

  // When the computer sleeps until 10:00 on 2 January, its timers paused, and then wakes for a minute
  await page.clock.setSystemTime(new Date("2027-01-01T23:00:00Z"))
  await page.clock.runFor(60_000)

  // Then the screen has moved on to January 2027
  await expect(month).toHaveText("January 2027")
})

test("a screen whose clock is set back an hour before midnight still moves on at midnight", async ({
  page,
}) => {
  // Given the screen open at 23:59 on 31 December 2026 in Sydney
  await page.clock.install({ time: new Date("2026-12-31T12:59:00Z") })
  await page.goto("/")
  const month = page.getByRole("combobox", { name: "Month" })
  await expect(month).toHaveText("December 2026")

  // When the clock is set back to 22:59, and two hours pass
  await page.clock.setSystemTime(new Date("2026-12-31T11:59:00Z"))
  await page.clock.runFor(2 * 60 * 60_000)

  // Then the screen has moved on to January 2027
  await expect(month).toHaveText("January 2027")
})

test("the last day's months stay on screen while the new day's load", async ({
  page,
  network,
}) => {
  // Given the screen open at 23:59 on 31 December 2026 in Sydney, and a backend that holds the
  // new day's months until let go
  let asked!: () => void
  const askedForNewDay = new Promise<void>((resolve) => (asked = resolve))
  let letGo!: () => void
  const held = new Promise<void>((resolve) => (letGo = resolve))
  network.use(
    handleMoneyInOut(async ({ request }) => {
      if (new URL(request.url).searchParams.get("today") !== "2027-01-01")
        return undefined // on to the baseline
      asked()
      await held
      return undefined
    })
  )
  await page.clock.install({ time: new Date("2026-12-31T12:59:00Z") })
  await page.goto("/")
  const december = page.getByRole("region", { name: "December 2026" })
  await expect(december).toBeVisible()

  // When midnight passes, and the new day's months are on their way
  await page.clock.runFor(120_000)
  await askedForNewDay

  // Then December stays on screen until they come
  await expect(december).toBeVisible()
  letGo()
  await expect(page.getByRole("combobox", { name: "Month" })).toHaveText(
    "January 2027"
  )
})

test("while the months load, the screen shows their shape: three cards, the chart and the table's rows", async ({
  page,
  network,
}) => {
  // Given a backend that holds the months until let go
  let letGo!: () => void
  const held = new Promise<void>((resolve) => (letGo = resolve))
  network.use(
    handleMoneyInOut(async () => {
      await held
      return undefined // on to the baseline
    })
  )

  // When the screen opens
  await page.goto("/")

  // Then it shows a placeholder for each card's caption and figure, one for the chart, and one
  // for each of three rows' description and amount
  const loading = page.getByRole("status", { name: "Loading Money in & out" })
  await expect(loading.locator('[data-slot="skeleton"]')).toHaveCount(
    3 * 2 + 1 + 3 * 2
  )
  letGo()
  await expect(loading).toBeHidden()
})

test("while a month's transactions load, its table shows three rows' shape under its header", async ({
  page,
  network,
}) => {
  // Given a backend that holds December's transactions until let go
  let letGo!: () => void
  const held = new Promise<void>((resolve) => (letGo = resolve))
  network.use(
    handleMonthTransactions(async () => {
      await held
      return undefined // on to the baseline
    })
  )

  // When the screen opens on December
  await page.goto("/")

  // Then the table shows a placeholder for each of three rows' description and amount
  const table = page.getByRole("table", {
    name: "December 2026's transactions",
  })
  const loading = table.getByRole("status", {
    name: "Loading December 2026's transactions",
  })
  await expect(loading.locator('[data-slot="skeleton"]')).toHaveCount(3 * 2)
  letGo()
  await expect(loading).toBeHidden()
})

test("a click beside the columns leaves the selected month as it was", async ({
  page,
}) => {
  // Given the screen on December, with the pointer having shown November's tooltip
  await page.goto("/")
  const month = page.getByRole("combobox", { name: "Month" })
  await expect(month).toHaveText("December 2026")
  const plot = (await chart(page).getByRole("application").boundingBox())!
  const tick = (await chart(page)
    .getByText("Nov", { exact: true })
    .boundingBox())!
  const y = plot.y + plot.height / 3
  await page.mouse.move(tick.x + tick.width / 2, y)
  await expect(chart(page).getByText("November 2026")).toBeVisible()

  // When the user clicks on the amount axis, left of January, and in the margin right of December
  await page.mouse.click(plot.x + 4, y)
  await page.mouse.click(plot.x + plot.width - 2, y)

  // Then December is still the month shown
  await expect(month).toHaveText("December 2026")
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

test("clicking the empty column of a month with no transactions selects it", async ({
  page,
}) => {
  // Given the screen on December, and October 2026 with no transactions
  await page.goto("/")
  await expect(
    page.getByRole("region", { name: "December 2026" })
  ).toBeVisible()

  // When the user clicks October's empty column
  const plot = (await chart(page).getByRole("application").boundingBox())!
  const tick = (await chart(page)
    .getByText("Oct", { exact: true })
    .boundingBox())!
  const [x, y] = [tick.x + tick.width / 2, plot.y + plot.height / 3]
  await page.mouse.move(x, y)
  await expect(chart(page).getByText("October 2026")).toBeVisible()
  await page.mouse.click(x, y)

  // Then October is the month shown
  await expect(page.getByRole("combobox", { name: "Month" })).toHaveText(
    "October 2026"
  )
  await expect(page.getByRole("region", { name: "October 2026" })).toBeVisible()
})

test("hovering a month's column shows its figures as the cards do, signed", async ({
  page,
}) => {
  // Given the screen on December 2026
  await page.goto("/")
  await expect(
    page.getByRole("region", { name: "December 2026" })
  ).toBeVisible()

  // When the user hovers December's column
  const plot = (await chart(page).getByRole("application").boundingBox())!
  const tick = (await chart(page)
    .getByText("Dec", { exact: true })
    .boundingBox())!
  await page.mouse.move(tick.x + tick.width / 2, plot.y + plot.height / 3)

  // Then the tooltip shows its Money in and Money out signed, as Amounts
  await expect(chart(page).getByText("December 2026")).toBeVisible()
  await expect(chart(page).getByText("+5,020.00")).toBeVisible()
  await expect(chart(page).getByText("−573.45")).toBeVisible()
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

test("a month's money in rises from the zero line and its money out hangs below it", async ({
  page,
}) => {
  // Given the screen on December, with money in and money out
  await page.goto("/")
  const plot = chart(page).getByRole("application")

  // When the chart is drawn
  const boxOf = (label: string) =>
    plot.getByLabel(label, { exact: true }).boundingBox()
  // Polled: Recharts animates the columns in, and a column not yet drawn has no box.
  const gapAtZero = async () => {
    const moneyIn = await boxOf("December 2026, money in")
    const moneyOut = await boxOf("December 2026, money out")
    if (!moneyIn || !moneyOut) return undefined
    return Math.round(moneyOut.y - (moneyIn.y + moneyIn.height))
  }

  // Then money out starts where money in ends, at the zero line, and runs down
  await expect.poll(gapAtZero).toBe(0)
})

test("a month's clickable slot behind its columns is drawn clear", async ({
  page,
}) => {
  // Given the screen on December
  await page.goto("/")

  // When the chart is drawn
  const slots = chart(page).locator("path.recharts-bar-background-rectangle")
  await expect(slots.first()).toBeAttached()

  // Then no month's slot paints over the plot
  for (const fill of await slots.evaluateAll((paths) =>
    paths.map((path) => getComputedStyle(path).fill)
  ))
    expect(fill).toBe("rgba(0, 0, 0, 0)")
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

test("a month with no transactions shows zero figures and says it has none", async ({
  page,
}) => {
  // Given October 2026 has no transactions
  await page.goto("/")

  // When the user chooses it
  await page.getByRole("combobox", { name: "Month" }).click()
  await page.getByRole("option", { name: "October 2026" }).click()

  // Then its figures are zero and its table says it has no transactions
  const figures = page.getByRole("region", { name: "October 2026" })
  for (const name of ["Money in", "Money out", "Net"]) {
    await expect(figures.getByRole("group", { name })).toHaveText(`${name}0.00`)
  }
  const table = page.getByRole("table", { name: "October 2026's transactions" })
  await expect(table.getByText("No transactions this month")).toBeVisible()
  await expect(table.getByRole("row")).toHaveCount(2)
})

test("a long month's table keeps its header in view while its rows scroll", async ({
  page,
  network,
}) => {
  // Given December has 40 transactions, more than the window shows
  network.use(
    handleMonthTransactions({
      body: Array.from({ length: 40 }, (_, i) => ({
        id: 100 + i,
        date: `2026-12-${String(28 - Math.floor(i / 2)).padStart(2, "0")}`,
        description: `Groceries ${40 - i}`,
        account: everyday,
        amountCents: -(1_000 + i),
        category: "Uncategorised",
      })),
    })
  )
  await page.goto("/")
  const table = page.getByRole("table", {
    name: "December 2026's transactions",
  })
  const lastRow = table.getByRole("row", { name: /Groceries 1 / })

  // When the user scrolls to its last row
  await lastRow.scrollIntoViewIfNeeded()

  // Then its column names are still in view above the rows
  await expect(lastRow).toBeInViewport()
  await expect(
    table.getByRole("columnheader", { name: "Date" })
  ).toBeInViewport()
})
