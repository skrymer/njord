import type { Locator, Page } from "@playwright/test"

import {
  handleMoneyInOut,
  handleMonthTransactions,
} from "@/api/generated/msw.gen"

import { everyday } from "../test/mocks/handlers/accounts"
import {
  laterImport,
  moneyThatGrowsOnImport,
  moneyThatShrinksOnUndo,
  pairedTransfer,
  summaryOf,
  transaction,
  unpairedTransfer,
} from "../test/mocks/handlers/money-in-out"
import { expectToScroll, isCutShort } from "./support/layout"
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

/** A backend whose months of 2026 have [dollars] in and out, January first; the rest have none. */
function months2026(dollars: [moneyIn: number, moneyOut: number][]) {
  return handleMoneyInOut({
    body: summaryOf(
      Array.from({ length: 12 }, (_, i) => {
        const [moneyIn, moneyOut] = dollars[i] ?? [0, 0]
        return {
          month: `2026-${String(i + 1).padStart(2, "0")}`,
          moneyInCents: moneyIn * 100,
          moneyOutCents: -moneyOut * 100,
          netCents: (moneyIn - moneyOut) * 100,
        }
      })
    ),
  })
}

/** The hovered month's figures, beside its column. */
function tooltip(page: Page) {
  // eslint-disable-next-line playwright/no-raw-locators -- Recharts' own wrapper has no role or name
  return chart(page).locator(".recharts-tooltip-wrapper")
}

/** The bar or the net dot a label names, such as "December 2026, money in". */
function mark(page: Page, label: string) {
  return chart(page).getByLabel(label, { exact: true })
}

/** A month's column in the chart: its full-height share of the plot, its name included. */
function column(page: Page, month: string) {
  return chart(page).getByRole("radio", { name: month })
}

/** What draws the band and the focus ring of a month's column. */
function columnLabel(page: Page, month: string) {
  // eslint-disable-next-line playwright/no-raw-locators -- a label has no role; its radio button has the name
  return chart(page).locator("label").filter({ hasText: month })
}

/** An answer [held] back until [letGo] is called. */
function hold() {
  let letGo!: () => void
  const held = new Promise<void>((resolve) => (letGo = resolve))
  return { held, letGo }
}

test("the chart's 12 months end with the user's local month, not UTC's", async ({
  page,
}) => {
  // Given it is 1 December in Sydney and still 30 November in UTC
  // When the user opens the app
  await page.goto("/")

  // Then the chart runs January to December 2026, and December is the month shown
  // The month axis's labels, in order, then the amount axis's, in dollars.
  await expect(chart(page)).toContainText(
    "JanFebMarAprMayJunJulAugSepOctNovDec"
  )
  await expect(chart(page)).toContainText("−$2,000$0$2,000$4,000$6,000")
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
  const { held, letGo } = hold()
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
  const { held, letGo } = hold()
  network.use(
    handleMoneyInOut(async () => {
      await held
      return undefined // on to the baseline
    })
  )

  // When the screen opens
  await page.goto("/")

  // Then it shows a placeholder for each card's caption and figure, for the chart's title, its
  // totals, its legend and the chart itself, and for each of three rows' description and amount
  const loading = page.getByRole("status", { name: "Loading Money in & out" })
  // eslint-disable-next-line playwright/no-restricted-locators -- a placeholder has no role, label or text
  await expect(loading.getByTestId("skeleton")).toHaveCount(3 * 2 + 4 + 3 * 2)
  letGo()
  await expect(loading).toBeHidden()
})

// In the smallest window, the legend goes under the totals.
for (const width of [1024, 1280]) {
  test(`the chart lands where its placeholder was, so the page doesn't jump when the months load, in a window ${width}px wide`, async ({
    page,
    network,
  }) => {
    // Given a screen waiting for its months, a placeholder where the chart will be
    const { held, letGo } = hold()
    network.use(
      handleMoneyInOut(async () => {
        await held
        return undefined // on to the baseline
      })
    )
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/")
    const loading = page.getByRole("status", { name: "Loading Money in & out" })
    // eslint-disable-next-line playwright/no-restricted-locators -- a placeholder has no role, label or text
    const chartPlaceholder = loading.getByTestId("card").first()
    const placeholder = (await chartPlaceholder.boundingBox())!

    // When the months arrive
    letGo()
    await expect(mark(page, "December 2026, net")).toBeVisible()

    // Then the chart's card starts and ends where the placeholder did, give or take its text's height
    const card = (await chart(page).boundingBox())!
    expect(Math.abs(card.y - placeholder.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(card.height - placeholder.height)).toBeLessThanOrEqual(4)
  })
}

test("clicking another month's column swaps the table's rows in one go, with no placeholder between", async ({
  page,
  network,
}) => {
  // Given December's rows on screen, a backend that holds November's until let go, and a stopped clock
  const { held, letGo } = hold()
  network.use(
    handleMonthTransactions(async ({ request }) => {
      if (new URL(request.url).searchParams.get("month") === "2026-11")
        await held
      return undefined // on to the baseline
    })
  )
  await page.clock.install({ time: new Date("2026-12-20T01:00:00Z") })
  await page.goto("/")
  const row = (name: string) => page.getByRole("cell", { name, exact: true })
  await expect(row("Rent")).toBeVisible()
  await page.clock.pauseAt(new Date("2026-12-20T01:10:00Z"))
  const table = page.getByRole("table")
  const height = async () => (await table.boundingBox())!.height
  const before = await height()

  // When the user clicks November's column
  await column(page, "November 2026").click()
  await expect(
    page.getByRole("region", { name: "November 2026" })
  ).toBeVisible()

  // Then December's rows stay, the table as tall as it was, until November's take their place
  await expect(row("Rent")).toBeVisible()
  expect(Math.abs((await height()) - before)).toBeLessThanOrEqual(1)
  letGo()
  await expect(async () => {
    await page.clock.runFor(1) // well under the 0.3 seconds the rows may stand in
    await expect(row("Fuel")).toBeVisible({ timeout: 100 })
  }).toPass()
  await expect(row("Rent")).toBeHidden()
})

test("while a month's transactions load, its table shows three rows' shape under its header", async ({
  page,
  network,
}) => {
  // Given a backend that holds December's transactions until let go
  const { held, letGo } = hold()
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
  // eslint-disable-next-line playwright/no-restricted-locators -- a placeholder has no role, label or text
  await expect(loading.getByTestId("skeleton")).toHaveCount(3 * 2)
  letGo()
  await expect(loading).toBeHidden()
})

test("a click beside the columns leaves the selected month as it was", async ({
  page,
}) => {
  // Given the screen on December, with the pointer having shown November's figures
  await page.goto("/")
  const month = page.getByRole("combobox", { name: "Month" })
  await expect(month).toHaveText("December 2026")
  await column(page, "November 2026").hover()
  await expect(tooltip(page).getByText("November 2026")).toBeVisible()
  const january = (await column(page, "January 2026").boundingBox())!
  const december = (await column(page, "December 2026").boundingBox())!

  // When the user clicks on the amount axis, left of January, and in the margin right of December
  await page.mouse.click(january.x - 20, january.y + january.height / 2)
  await page.mouse.click(
    december.x + december.width + 3,
    december.y + december.height / 2
  )

  // Then December is still the month shown
  await expect(month).toHaveText("December 2026")
  await expect(
    page.getByRole("region", { name: "December 2026" })
  ).toBeVisible()
})

/** The colour of the band behind a month's column. */
function bandOf(page: Page, month: string) {
  return columnLabel(page, month).evaluate(
    (label) => getComputedStyle(label).backgroundColor
  )
}

for (const theme of ["light", "dark"] as const) {
  test(`the selected month stands on a band, a hovered one on a quieter band, and the others on none, in ${theme} mode`, async ({
    page,
  }) => {
    // Given the screen on December, in the theme
    await page.emulateMedia({ colorScheme: theme })
    await page.goto("/")
    const none = "rgba(0, 0, 0, 0)"

    // When the user hovers November
    await column(page, "November 2026").hover()

    // Then December has its band, November another, and October none
    await expect.poll(() => bandOf(page, "December 2026")).not.toBe(none)
    await expect.poll(() => bandOf(page, "November 2026")).not.toBe(none)
    expect(await bandOf(page, "October 2026")).toBe(none)
    expect(await bandOf(page, "November 2026")).not.toBe(
      await bandOf(page, "December 2026")
    )

    // And December's name is the bold one
    const weightOf = (name: string) =>
      chart(page)
        .getByText(name, { exact: true })
        .evaluate((label) => Number(getComputedStyle(label).fontWeight))
    expect(await weightOf("Dec")).toBeGreaterThanOrEqual(600)
    expect(await weightOf("Nov")).toBe(400)
  })
}

test("a click anywhere in a month's column selects it, from its top corner to its name", async ({
  page,
}) => {
  // Given the screen on December, the month checked in the chart
  await page.goto("/")
  const checked = chart(page).getByRole("radio", { checked: true })
  await expect(checked).toHaveAccessibleName("December 2026")

  // When the user clicks the top left corner of November's column
  const november = (await column(page, "November 2026").boundingBox())!
  await page.mouse.click(november.x + 2, november.y + 2)

  // Then November is selected
  await expect(checked).toHaveAccessibleName("November 2026")
  await expect(
    page.getByRole("region", { name: "November 2026" })
  ).toBeVisible()

  // And a click on October's name selects October
  await chart(page).getByText("Oct", { exact: true }).click({ force: true })
  await expect(checked).toHaveAccessibleName("October 2026")
})

/** Whether a month's column has a ring round it: the mark of keyboard focus. */
function hasRing(page: Page, month: string) {
  return columnLabel(page, month).evaluate(
    (label) => getComputedStyle(label).boxShadow !== "none"
  )
}

test("the keyboard moves through the chart's months, with a ring on the one in focus", async ({
  page,
}) => {
  // Given the screen on December, the focus on the button before the chart
  await page.goto("/")
  const checked = chart(page).getByRole("radio", { checked: true })
  await expect(checked).toHaveAccessibleName("December 2026")
  await page.getByRole("button", { name: "Import CSV" }).focus()

  // When the user tabs into the chart and presses the left arrow key
  await page.keyboard.press("Tab")
  await expect(checked).toBeFocused()
  await page.keyboard.press("ArrowLeft")

  // Then November is selected, focused and ringed
  await expect(checked).toHaveAccessibleName("November 2026")
  await expect(checked).toBeFocused()
  await expect(
    page.getByRole("region", { name: "November 2026" })
  ).toBeVisible()
  await expect.poll(() => hasRing(page, "November 2026")).toBe(true)

  // And the right arrow key goes back to December
  await page.keyboard.press("ArrowRight")
  await expect(checked).toHaveAccessibleName("December 2026")
  await expect(checked).toBeFocused()

  // And one Tab leaves the chart
  await page.keyboard.press("Tab")
  // eslint-disable-next-line playwright/no-raw-locators -- whatever in the chart has the focus, of any role
  await expect(chart(page).locator(":focus")).toHaveCount(0)
})

test("a click low in a month's column leaves a scrolled page where it was", async ({
  page,
}) => {
  // Given a window so low that the page is scrolled past the chart's top to reach its months' names
  await page.setViewportSize({ width: 1024, height: 500 })
  await page.goto("/")
  await expect(page.getByRole("cell", { name: "Rent" })).toBeVisible()
  await page.mouse.move(600, 250)
  await page.mouse.wheel(0, 250)
  const top = async (month: string) =>
    (await column(page, month).boundingBox())!.y
  await expect.poll(() => top("December 2026")).toBeLessThan(0)
  const before = await top("December 2026")

  // When the user clicks December's name, at the foot of its column
  const { x, y, width, height } = (await column(
    page,
    "December 2026"
  ).boundingBox())!
  await page.mouse.click(x + width / 2, y + height - 10)
  await expect(
    chart(page).getByRole("radio", { name: "December 2026" })
  ).toBeFocused()

  // Then the page hasn't moved
  expect(Math.abs((await top("December 2026")) - before)).toBeLessThanOrEqual(1)
})

test("clicking a month's column draws no box round the plot", async ({
  page,
}) => {
  // Given the screen on December
  await page.goto("/")
  const november = (await column(page, "November 2026").boundingBox())!
  const middle = november.y + november.height / 2

  // When the user clicks November's column, in its middle and on each pixel of its edges
  const outlined = () =>
    chart(page).evaluate((card) =>
      [...card.querySelectorAll("*")]
        .filter((part) => getComputedStyle(part).outlineStyle !== "none")
        .map((part) => part.getAttribute("class"))
    )
  const whilePressed = []
  const edges = [november.x, november.x + november.width]
  for (const x of [
    ...edges.flatMap((edge) => [-1.5, -0.5, 0.5, 1.5].map((by) => edge + by)),
    november.x + november.width / 2,
  ]) {
    await page.mouse.move(x, middle)
    await page.mouse.down()
    whilePressed.push(...(await outlined()))
    await page.mouse.up()
  }
  await expect(
    page.getByRole("region", { name: "November 2026" })
  ).toBeVisible()

  // Then nothing in the chart has the browser's focus outline, nor had it while the button was down
  expect(whilePressed).toEqual([])
  expect(await outlined()).toEqual([])
})

test("clicking the empty column of a month with no transactions selects it", async ({
  page,
}) => {
  // Given the screen on December, and October 2026 with no transactions
  await page.goto("/")
  await expect(
    page.getByRole("region", { name: "December 2026" })
  ).toBeVisible()

  // When the user points at the middle of October's empty column, which shows its figures, and clicks
  await column(page, "October 2026").hover()
  await expect(tooltip(page).getByText("October 2026")).toBeVisible()
  await column(page, "October 2026").click()

  // Then October is the month shown
  await expect(page.getByRole("combobox", { name: "Month" })).toHaveText(
    "October 2026"
  )
  await expect(page.getByRole("region", { name: "October 2026" })).toBeVisible()
})

test("hovering a month's column shows its Money in, Money out and Net as the cards do, signed", async ({
  page,
  network,
}) => {
  // Given a January that spent more than it earned
  network.use(months2026([[4_480, 5_890]]))
  await page.goto("/")

  // When the user hovers its column
  await column(page, "January 2026").hover()

  // Then its figures show beside it, as Amounts
  await expect(tooltip(page).getByText("January 2026")).toBeVisible()
  await expect(tooltip(page).getByText("+4,480.00")).toBeVisible()
  await expect(tooltip(page).getByText("−5,890.00")).toBeVisible()
  await expect(tooltip(page).getByText("−1,410.00")).toBeVisible()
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

/** The first colour of the gradient a mark is filled with, and whether its outline is curved. */
function lookOf(mark: Locator) {
  return mark.evaluate((shape) => {
    const id = /url\("?#([^")]+)"?\)/.exec(getComputedStyle(shape).fill)?.[1]
    const stop = id && document.getElementById(id)?.querySelector("stop")
    return {
      fadesFrom: stop ? getComputedStyle(stop).stopColor : "no gradient",
      curved: /[ac]/i.test(shape.getAttribute("d") ?? ""),
    }
  })
}

test("hovering a month's name shows its figures, as the column above it does", async ({
  page,
}) => {
  // Given the screen on December
  await page.goto("/")
  await expect(mark(page, "December 2026, net")).toBeVisible()

  // When the user points at November's name, then moves along to October's
  await chart(page).getByText("Nov", { exact: true }).hover({ force: true })
  await expect(tooltip(page).getByText("November 2026")).toBeVisible()
  await chart(page).getByText("Oct", { exact: true }).hover({ force: true })

  // Then October's figures show
  await expect(tooltip(page).getByText("October 2026")).toBeVisible()
})

test("the chart has issue #56's look: rounded bars fading in their own colours, a glowing net line over a light fill, a zero line and a dashed grid", async ({
  page,
}) => {
  // Given the screen on December
  await page.goto("/")
  const plot = chart(page)
  const accent = await colourOf(page, "--primary")

  // When the chart is drawn
  await expect(mark(page, "December 2026, money in")).toBeVisible()

  // Then each bar is rounded and fades from its series' colour
  expect(await lookOf(mark(page, "December 2026, money in"))).toEqual({
    fadesFrom: await colourOf(page, "--money-in"),
    curved: true,
  })
  expect(await lookOf(mark(page, "December 2026, money out"))).toEqual({
    fadesFrom: await colourOf(page, "--money-out"),
    curved: true,
  })

  // And the net line glows in the accent colour, over a fill that fades from it
  // eslint-disable-next-line playwright/no-raw-locators -- the drawn line has no role or name
  const line = plot.locator(".recharts-line-curve")
  await expect(line).toHaveCSS("stroke", accent)
  // eslint-disable-next-line playwright/no-raw-locators -- the line's group has no role or name
  await expect(plot.locator(".recharts-line")).toHaveCSS(
    "filter",
    /drop-shadow/
  )
  // eslint-disable-next-line playwright/no-raw-locators -- the fill has no role or name
  expect(await lookOf(plot.locator(".recharts-area-area"))).toEqual({
    fadesFrom: accent,
    curved: true,
  })

  // And only the amounts get grid lines, dashed, with a zero line and no axis lines
  // eslint-disable-next-line playwright/no-raw-locators -- the zero line has no role or name
  await expect(plot.locator(".recharts-reference-line")).toHaveCount(1)
  // eslint-disable-next-line playwright/no-raw-locators -- grid lines have no role or name
  const gridLines = plot.locator(".recharts-cartesian-grid-horizontal line")
  await expect(gridLines.first()).toHaveCSS("stroke-dasharray", "4px, 4px")
  await expect(gridLines).toHaveCount(await plot.getByText("$").count())
  await expect(
    // eslint-disable-next-line playwright/no-raw-locators -- grid lines have no role or name
    plot.locator(".recharts-cartesian-grid-vertical line")
  ).toHaveCount(0)
  // eslint-disable-next-line playwright/no-raw-locators -- axis lines have no role or name
  await expect(plot.locator(".recharts-cartesian-axis-line")).toHaveCount(0)
  // eslint-disable-next-line playwright/no-raw-locators -- axis lines have no role or name
  await expect(plot.locator(".recharts-cartesian-axis-tick-line")).toHaveCount(
    0
  )
})

test("a month's money in and money out stand side by side, both rising from the zero line", async ({
  page,
}) => {
  // Given December has 5,020.00 in and 573.45 out
  await page.goto("/")

  // When the chart is drawn
  const bars = async () => {
    const moneyIn = await mark(page, "December 2026, money in").boundingBox()
    const moneyOut = await mark(page, "December 2026, money out").boundingBox()
    if (!moneyIn || !moneyOut) return undefined
    return {
      sideBySide: moneyIn.x + moneyIn.width <= moneyOut.x + 1,
      sameFoot:
        Math.abs(moneyIn.y + moneyIn.height - (moneyOut.y + moneyOut.height)) <=
        1,
      moreInThanOut: moneyIn.height > moneyOut.height,
    }
  }

  // Then money in is left of money out, on the same foot, and the taller of the two
  await expect
    .poll(bars)
    .toEqual({ sideBySide: true, sameFoot: true, moreInThanOut: true })
})

test("a month's net is a dot on the net line: above zero when it earned more, below when it spent more", async ({
  page,
  network,
}) => {
  // Given a January that earned more than it spent, and a February that spent more
  network.use(
    months2026([
      [5_620, 4_430],
      [4_480, 5_890],
    ])
  )

  // When the chart is drawn
  await page.goto("/")
  const againstZero = async (month: string) => {
    const bar = await mark(page, `${month}, money in`).boundingBox()
    const dot = await mark(page, `${month}, net`).boundingBox()
    if (!bar || !dot) return "not drawn"
    return dot.y + dot.height / 2 < bar.y + bar.height ? "above" : "below"
  }

  // Then January's dot is above the zero line and February's below it, where the axis is negative
  await expect.poll(() => againstZero("January 2026")).toBe("above")
  await expect.poll(() => againstZero("February 2026")).toBe("below")
  await expect(chart(page).getByText("−$2,000", { exact: true })).toBeVisible()
})

for (const width of [1024, 2560]) {
  test(`a month's bars fill most of its column in a window ${width}px wide`, async ({
    page,
  }) => {
    // Given a window of that width
    await page.setViewportSize({ width, height: 900 })

    // When the chart is drawn
    await page.goto("/")
    const december = (await column(page, "December 2026").boundingBox())!
    const filled = async () => {
      const [moneyIn, moneyOut] = [
        await mark(page, "December 2026, money in").boundingBox(),
        await mark(page, "December 2026, money out").boundingBox(),
      ]
      if (!moneyIn || !moneyOut) return 0
      return (moneyIn.width + moneyOut.width) / december.width
    }

    // Then December's two bars take more than half of its column, with room between the months
    await expect.poll(filled).toBeGreaterThan(0.5)
    expect(await filled()).toBeLessThan(0.7)

    // And their corners are rounded, not half-circles, so the top of a wide bar still reads level
    const levelTop = await mark(page, "December 2026, money in").evaluate(
      (shape) => {
        const bar = shape as SVGPathElement
        const { x, y, width } = bar.getBBox()
        const at = bar.ownerSVGElement!.createSVGPoint()
        at.x = x + width / 4
        at.y = y + 1
        return bar.isPointInFill(at)
      }
    )
    expect(levelTop).toBe(true)
  })
}

test("every month's name shows in the smallest window the app is designed for", async ({
  page,
}) => {
  // Given a window 1024px wide
  await page.setViewportSize({ width: 1024, height: 900 })

  // When the chart is drawn
  await page.goto("/")

  // Then all 12 months are named under it
  await expect(chart(page)).toContainText(
    "JanFebMarAprMayJunJulAugSepOctNovDec"
  )
})

test("the amount axis names each amount once when every month's amounts are tiny", async ({
  page,
  network,
}) => {
  // Given 12 months with nothing but $2.41 of interest in January
  network.use(months2026([[2.41, 0]]))

  // When the chart is drawn
  await page.goto("/")
  await expect(chart(page).getByText("$0", { exact: true })).toBeVisible()

  // Then its amounts are whole dollars, none of them twice
  await expect(chart(page).getByText(/^\$\d+$/)).toHaveText([
    "$0",
    "$1",
    "$2",
    "$3",
    "$4",
  ])
})

for (const { january, longest } of [
  {
    january: [1_234_567, 5_890],
    longest: "$1,400,000",
  },
  {
    january: [5_620, 1_234_567],
    longest: "−$1,300,000",
  },
] as const) {
  test(`the amount axis shows a large amount whole: ${longest}`, async ({
    page,
    network,
  }) => {
    // Given a January the user sold or bought a house in
    network.use(months2026([[...january]]))

    // When the chart is drawn
    await page.goto("/")
    const label = chart(page).getByText(longest, { exact: true })

    // Then the axis's longest label starts inside the chart, and ends before January's column
    await expect(label).toBeVisible()
    const startsInside = async () => {
      // eslint-disable-next-line playwright/no-raw-locators -- the drawing itself has no role or name
      const plot = (await chart(page)
        .locator("svg.recharts-surface")
        .boundingBox())!
      return (await label.boundingBox())!.x - plot.x
    }
    await expect.poll(startsInside).toBeGreaterThanOrEqual(-1)
    const { x, width } = (await label.boundingBox())!
    const first = (await column(page, "January 2026").boundingBox())!
    expect(x + width).toBeLessThanOrEqual(first.x + 1)
  })
}

for (const theme of ["light", "dark"] as const) {
  test(`the names of the months and the axis's amounts are in the muted ink in ${theme} mode`, async ({
    page,
  }) => {
    // Given the theme
    await page.emulateMedia({ colorScheme: theme })

    // When the chart is drawn, with December selected
    await page.goto("/")
    const inkOf = (label: string) =>
      chart(page)
        .getByText(label, { exact: true })
        .evaluate((text) => getComputedStyle(text).fill)
    await expect(chart(page).getByText("Nov", { exact: true })).toBeVisible()

    // Then the other months' names and the amounts take the theme's muted ink, December the full one
    const muted = await colourOf(page, "--muted-foreground")
    expect(await inkOf("Nov")).toBe(muted)
    expect(await inkOf("$2,000")).toBe(muted)
    expect(await inkOf("Dec")).toBe(await colourOf(page, "--foreground"))
  })
}

test("hovering a month adds nothing to the plot but its band and its figures", async ({
  page,
}) => {
  // Given the chart, with no month hovered
  await page.goto("/")
  await expect(mark(page, "November 2026, net")).toBeVisible()
  // eslint-disable-next-line playwright/no-raw-locators -- every shape drawn, named or not
  const marks = chart(page).locator("svg.recharts-surface :is(circle, path)")
  const before = await marks.count()

  // When the user hovers November
  await column(page, "November 2026").hover()
  await expect(tooltip(page).getByText("November 2026")).toBeVisible()

  // Then no cursor line and no second dot are drawn over it
  await expect(marks).toHaveCount(before)
})

test("the chart is drawn whole at once, with nothing sliding in", async ({
  page,
}) => {
  // Given a page that keeps the net line and its fill as they were first drawn
  await page.addInitScript(() => {
    const first: Record<string, string> = {}
    Object.assign(window, { firstDrawn: first })
    new MutationObserver(() => {
      for (const name of ["line-curve", "area-area"]) {
        const drawn = document.querySelector(`.recharts-${name}`)
        if (drawn && !(name in first)) {
          // Recharts names a clip on the fill's first draw even with its animation off. Only one that
          // exists hides anything.
          const clip =
            drawn.closest("[clip-path*=animationClipPath]") &&
            document.querySelector("clipPath[id^=animationClipPath]")
          first[name] =
            `${drawn.getAttribute("stroke-dasharray") ?? "whole"}${clip ? ", clipped" : ""}`
        }
      }
    }).observe(document, { childList: true, subtree: true, attributes: true })
  })

  // When the chart is drawn
  await page.goto("/")
  await expect(mark(page, "December 2026, net")).toBeVisible()

  // Then both were whole from the start
  const first = await page.evaluate(
    () => (window as unknown as { firstDrawn: unknown }).firstDrawn
  )
  expect(first).toEqual({ "line-curve": "whole", "area-area": "whole" })
})

test("a Transfer's label is an arrows icon and its words, in the muted ink", async ({
  page,
  network,
}) => {
  // Given a month with a paired Transfer
  network.use(handleMonthTransactions({ body: pairedTransfer() }))

  // When the screen opens
  await page.goto("/")
  const words = page
    .getByRole("row", { name: /Transfer to xx4021/ })
    .getByText("Transfer ·")
  await expect(words).toBeVisible()

  // Then the icon is just before the words, on their line, and both are muted
  // eslint-disable-next-line playwright/no-raw-locators -- the icon is decoration, with no role or name
  const icon = words.locator("xpath=preceding-sibling::*[1]")
  await expect(icon).toHaveClass(/lucide-arrow-left-right/)
  const iconBox = (await icon.boundingBox())!
  const wordsBox = (await words.boundingBox())!
  expect(iconBox.x + iconBox.width).toBeLessThanOrEqual(wordsBox.x + 1)
  expect(iconBox.y).toBeLessThan(wordsBox.y + wordsBox.height)
  expect(iconBox.y + iconBox.height).toBeGreaterThan(wordsBox.y)
  const muted = await colourOf(page, "--muted-foreground")
  await expect(words).toHaveCSS("color", muted)
  await expect(icon).toHaveCSS("stroke", muted)
})

test("a rejected match's label is its words alone, muted, with no icon", async ({
  page,
  network,
}) => {
  // Given a month with two the user unpaired
  network.use(handleMonthTransactions({ body: unpairedTransfer() }))

  // When the screen opens
  await page.goto("/")
  const words = page
    .getByRole("row", { name: /Transfer to xx4021/ })
    .getByText("Not a transfer ·")

  // Then nothing comes before the words, which are muted
  await expect(words).toHaveCSS(
    "color",
    await colourOf(page, "--muted-foreground")
  )
  // eslint-disable-next-line playwright/no-raw-locators -- an icon is decoration, with no role or name
  await expect(words.locator("xpath=preceding-sibling::*")).toHaveCount(0)
})

test("a Transfer's label is whole beside its description, or under one too long for it, in the smallest window", async ({
  page,
  network,
}) => {
  // Given a window 1024px wide, and enough transactions to scroll: a Transfer, one with a long
  // description, and one into an Account with a long name
  const longName = "Joint Offset Savings for the House and the Garden ".repeat(
    3
  )
  const longDescription =
    "Transfer to xx4021 NetBank Christmas presents and the summer holiday, second part"
  const [side] = pairedTransfer()
  const [longAccount] = pairedTransfer({ ...everyday, id: 9, name: longName })
  network.use(
    handleMonthTransactions({
      body: [
        { ...side, id: 101, description: "Short" },
        { ...side, id: 102, description: longDescription },
        { ...longAccount, id: 103, description: "Into a long name" },
        ...Array.from({ length: 30 }, (_, i) =>
          transaction(i + 1, "2026-12-01", `Coffee ${i + 1}`, -550)
        ),
      ],
    })
  )
  await page.setViewportSize({ width: 1024, height: 768 })

  // When the screen opens
  await page.goto("/")
  const table = page.getByRole("table")
  const row = (name: RegExp) => table.getByRole("row", { name })
  await expect(row(/Short/)).toBeVisible()
  await expectToScroll(page)

  // Then a short description has its label beside it, and a long one has it below
  const boxes = async (name: RegExp, description: string) => {
    const own = row(name).getByText(description, { exact: true })
    const label = row(name).getByText("Transfer ·")
    return {
      own: (await own.boundingBox())!,
      label: (await label.boundingBox())!,
    }
  }
  const beside = await boxes(/Short/, "Short")
  expect(beside.label.x).toBeGreaterThan(beside.own.x + beside.own.width)
  expect(beside.label.y).toBeLessThan(beside.own.y + beside.own.height)
  const under = await boxes(/second part/, longDescription)
  expect(under.label.y).toBeGreaterThanOrEqual(
    under.own.y + under.own.height - 1
  )

  // And a long Account name ends inside its cell, whole on hover, with "Transfer" uncut before it
  const cut = row(/Into a long name/)
  const name = cut.getByTitle(longName)
  const cell = (await cut
    .getByRole("cell", { name: /Into a long name/ })
    .boundingBox())!
  const box = (await name.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(cell.x + cell.width + 1)
  expect(await isCutShort(name)).toBe(true)
  expect(await isCutShort(cut.getByText("Transfer ·"))).toBe(false)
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

for (const { january, arrow, colour } of [
  { january: [6_140, 4_610], arrow: "Up", colour: "--money-in" },
  { january: [4_480, 5_890], arrow: "Down", colour: "--money-out" },
] as const) {
  test(`the ${arrow} arrow beside the months' Net takes its direction's colour`, async ({
    page,
    network,
  }) => {
    // Given 12 months with transactions in January alone
    network.use(months2026([[...january]]))

    // When the chart shows
    await page.goto("/")

    // Then the arrow beside its Net has the colour of the way it points
    await expect(
      chart(page)
        .getByRole("group", { name: "Net" })
        .getByRole("img", { name: arrow })
    ).toHaveCSS("color", await colourOf(page, colour))
  })
}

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

test("an undone Import's transactions leave the figures and the table without a reload", async ({
  page,
  network,
}) => {
  // Given December with the three rows a later Import added, already read by the screen
  network.use(...moneyThatShrinksOnUndo())
  await page.goto("/")
  const table = page.getByRole("table", {
    name: "December 2026's transactions",
  })
  await expect(table.getByRole("row")).toHaveCount(8)
  const sidebar = page.getByRole("navigation", { name: "Workspace" })

  // When the user undoes that Import from its details on the Imports screen, and comes back
  await sidebar.getByRole("link", { name: "Imports" }).click()
  await page.getByRole("button", { name: laterImport.fileName }).click()
  const details = page.getByRole("dialog", { name: laterImport.fileName })
  await details.getByRole("button", { name: "Undo" }).click()
  const asking = page.getByRole("dialog", { name: "Undo this import?" })
  await asking.getByRole("button", { name: "Undo" }).click()
  await expect(details.getByText("Undone")).toBeVisible()
  await page.keyboard.press("Escape")
  await sidebar.getByRole("link", { name: "Money in & out" }).click()

  // Then December's Money out and the table are as they were before that Import
  await expect(
    page
      .getByRole("region", { name: "December 2026" })
      .getByRole("group", { name: "Money out" })
  ).toHaveText(/−573\.45/)
  await expect(table.getByRole("row")).toHaveCount(5)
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
        rejectedMatches: [],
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
