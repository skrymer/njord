import type { Locator, Page } from "@playwright/test"

import { expect, test } from "./support/network"

/** The example screen's frames, each named for the mode it keeps. */
const exampleFrames = (page: Page) =>
  page.getByRole("group", { name: /^(Light|Dark) mode$/ })

test("a type-scale step on a card sets the card's text size", async ({
  page,
}) => {
  // Given the design page
  await page.goto("/design")
  // When the hairline rule's example card, which takes the caption step, renders
  const rule = page.getByRole("group", {
    name: "Separate with hairlines, not shadows.",
  })
  // Then its text is caption-sized, not the card's base size
  await expect(rule.getByText("Money in").first()).toHaveCSS(
    "font-size",
    "12px"
  )
})

test("the rule on tabular figures shows a column with them and one without", async ({
  page,
}) => {
  // Given the design page
  await page.goto("/design")

  // When the rule's two columns show the same amounts, as Do and as Don't
  const amounts = page
    .getByRole("group", { name: "Line amounts up on tabular figures." })
    .getByText("6,421.18")

  // Then the first's digits are all as wide, and the second's are not
  await expect(amounts.first()).toHaveCSS(
    "font-variant-numeric",
    "tabular-nums"
  )
  await expect(amounts.last()).toHaveCSS(
    "font-variant-numeric",
    "proportional-nums"
  )
})

test("a Transfer's Amount is muted, since it is neither in nor out", async ({
  page,
}) => {
  // Given the design page, whose sample transactions include a Transfer
  await page.goto("/design")
  // When its row shows
  const transfer = page
    .getByRole("row", { name: /Transfer to NetBank Saver/ })
    .first()
    .getByText("1,500.00")
  // Then its Amount takes the muted colour, not money in's or out's
  const muted = await page.evaluate(() => {
    const probe = document.createElement("span")
    probe.style.color = "var(--muted-foreground)"
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
  await expect(transfer).toHaveCSS("color", muted)
})

test("the sample Transfer has the app's own label, naming the other Account, and keeps its Category", async ({
  page,
}) => {
  // Given the design page, whose sample transactions include a Transfer
  await page.goto("/design")

  // When its row shows
  const transfer = page
    .getByRole("row", { name: /Transfer to NetBank Saver/ })
    .first()

  // Then its description has the label, and its Category is the one it was imported with
  await expect(transfer.getByRole("cell").nth(1)).toHaveText(
    "Transfer to NetBank SaverTransfer · NetBank Saver"
  )
  await expect(transfer.getByText("Uncategorised")).toBeVisible()
})

test("the sample of a rejected match has the app's own label, and keeps its sign", async ({
  page,
}) => {
  // Given the design page, whose sample transactions include one whose match was rejected
  await page.goto("/design")

  // When its row shows
  const samples = page.getByRole("row", { name: /Not a transfer · Everyday/ })

  // Then its amount is money in
  await expect(samples.filter({ hasText: "+80.00" })).not.toHaveCount(0)
})

test("the design page shows the app's own note of what an answer in the review did", async ({
  page,
}) => {
  // Given the design page
  await page.goto("/design")

  // When its samples show
  const note = page.getByRole("status").filter({ hasText: "njord paired it" })

  // Then one is a note that names a pair njord made itself
  await expect(note).toHaveCount(1)
})

test("the sample Transfer has no button, as no sheet opens from it here", async ({
  page,
}) => {
  // Given the design page, whose sample transactions include a Transfer
  await page.goto("/design")

  // When its row shows
  const transfer = page
    .getByRole("row", { name: /Transfer to NetBank Saver/ })
    .first()
  await expect(transfer).toBeVisible()

  // Then nothing in it takes a press
  await expect(transfer.getByRole("button")).toHaveCount(0)
})

test("the example screen keeps one light and one dark frame in dark mode", async ({
  page,
}) => {
  // Given the design page
  await page.goto("/design")
  const lightFrame = page.getByRole("group", { name: "Light mode" })
  const darkFrame = page.getByRole("group", { name: "Dark mode" })
  await expect(exampleFrames(page)).toHaveCount(2)
  // When the user switches the page to dark
  await page.keyboard.press("d")
  // Then the two frames still differ: the first stays light, the second is dark
  await expect(page.locator("html")).toHaveClass(/dark/)
  const background = (frame: Locator) =>
    frame.evaluate((card) => getComputedStyle(card).backgroundColor)
  await expect
    .poll(
      async () =>
        (await background(lightFrame)) !== (await background(darkFrame))
    )
    .toBe(true)
  // And the light frame's fields take no dark-only styles: its search field stays unfilled
  const search = lightFrame
    .getByRole("group")
    .filter({ has: page.getByRole("textbox", { name: "Search descriptions" }) })
  await expect(search).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
})

test("the example screen's dark frame takes its dark styles in light mode", async ({
  page,
}) => {
  // Given the design page in light mode
  await page.goto("/design")
  await expect(page.locator("html")).toHaveClass(/light/)
  await expect(exampleFrames(page)).toHaveCount(2)
  // When the dark frame's search field renders
  const search = page
    .getByRole("group", { name: "Dark mode" })
    .getByRole("group")
    .filter({ has: page.getByRole("textbox", { name: "Search descriptions" }) })
  // Then it takes its dark-only fill
  await expect(search).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
})

test("the input group's focus cell shows the focus ring", async ({ page }) => {
  // Given the design page's field states
  await page.goto("/design")
  const groups = page
    .getByRole("group")
    .filter({ has: page.getByPlaceholder("0.00") })
  await expect(groups).toHaveCount(5)
  // When the default cell's input really takes focus
  await groups.nth(0).getByPlaceholder("0.00").focus()
  // Then the pinned focus cell looks as the really focused one does: ring and border
  const look = (index: number) =>
    groups.nth(index).evaluate((group) => {
      const style = getComputedStyle(group)
      return `${style.boxShadow} | ${style.borderColor}`
    })
  // (both re-read, since the border colour transitions)
  await expect.poll(async () => (await look(2)) === (await look(0))).toBe(true)
  expect(await look(0)).not.toBe(await look(1))
})

test("the design page shows the app's own chart, and a click on a month selects it there", async ({
  page,
}) => {
  // Given the design page
  await page.goto("/design")
  const chart = page.getByRole("region", { name: "Last 12 months" }).first()

  // When the user clicks a month of its chart
  await chart.getByRole("radio", { name: "March 2026" }).click()

  // Then that month is the selected one
  await expect(
    chart.getByRole("radio", { checked: true })
  ).toHaveAccessibleName("March 2026")
})

test("the design page shows njord's logo where the app has it: the wordmark, its icon at each size, and the splash", async ({
  page,
}) => {
  // Given the design page
  await page.goto("/design")

  // When its pictures of the logo show
  const wordmark = page
    .getByRole("figure", { name: /^Wordmark/ })
    .getByText("njord", { exact: true })
  const icons = page.getByRole("img", {
    name: /^The app's icon at \d+ pixels$/,
  })
  const splash = page.getByRole("img", {
    name: "The splash, saying Starting njord…",
  })

  // Then the wordmark is there with its rune
  // eslint-disable-next-line playwright/no-restricted-locators -- The rune is hidden from the accessibility tree, so no role, label or text finds it.
  await expect(wordmark.getByTestId("rune")).toBeVisible()
  // And the icon is there at each size, beside the splash, and every picture has loaded
  await expect(icons).toHaveCount(3)
  await expect(splash).toHaveCount(1)
  for (const picture of [...(await icons.all()), splash])
    await expect
      .poll(() =>
        picture.evaluate((image: HTMLImageElement) => image.naturalWidth)
      )
      .toBeGreaterThan(0)
})
