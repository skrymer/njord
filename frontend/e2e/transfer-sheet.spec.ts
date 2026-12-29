import type { Page } from "@playwright/test"

import { handleMonthTransactions } from "@/api/generated/msw.gen"

import { everyday } from "../test/mocks/handlers/accounts"
import {
  moneyThatPairs,
  moneyThatUnpairs,
  oneOutTwoIn,
  pairedTransfer,
  pairOf,
  rejectedPairOf,
  transaction,
  unpairedAndTaken,
} from "../test/mocks/handlers/money-in-out"
import { expectToScroll, isCutShort } from "./support/layout"
import { expect, test } from "./support/network"

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-20T09:30:00Z"))
})

function sheetOf(page: Page) {
  return page.getByRole("dialog", { name: "Transfer" })
}

type Box = { x: number; y: number; width: number; height: number }

const centreOf = ({ x, y, width, height }: Box) => ({
  x: x + width / 2,
  y: y + height / 2,
})

test("a click anywhere on a Transfer's row opens its sheet, and one on another row opens nothing", async ({
  page,
  network,
}) => {
  // Given a month with a paired Transfer
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  const row = page.getByRole("row", { name: /Transfer to xx4021/ })
  await expect(row).toBeVisible()
  const { width, height } = (await row.boundingBox())!

  // When the user clicks its corners and its middle in turn
  for (const position of [
    { x: 3, y: 3 },
    { x: width / 2, y: height / 2 },
    { x: width - 3, y: height - 3 },
  ]) {
    await row.click({ position })

    // Then each opens the sheet
    await expect(sheetOf(page)).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(sheetOf(page)).toBeHidden()
  }

  // And a click on a row that is no Transfer opens none
  await page.getByRole("row", { name: /Groceries/ }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
})

test("a double-click on a Transfer's row opens its sheet and leaves it open and paired, wherever its second press lands", async ({
  page,
  network,
}) => {
  // Given a month with a paired Transfer, its row scrolled to where the open sheet has Unpair
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  const row = page.getByRole("row", { name: /Transfer to xx4021/ })
  await row.click()
  const unpair = sheetOf(page).getByRole("button", { name: "Unpair" })
  await expect(unpair).toBeInViewport({ ratio: 1 })
  const target = centreOf((await unpair.boundingBox())!)
  await page.keyboard.press("Escape")
  await expect(sheetOf(page)).toBeHidden()
  const before = centreOf((await row.boundingBox())!)
  await page.mouse.wheel(0, before.y - target.y)
  await expect
    .poll(async () =>
      Math.abs(centreOf((await row.boundingBox())!).y - target.y)
    )
    .toBeLessThan(8)

  // When the user double-clicks it left of the sheet, and then under Unpair
  for (const x of [before.x, target.x]) {
    const { y } = centreOf((await row.boundingBox())!)
    await page.mouse.dblclick(x, y, { delay: 60 })

    // Then the sheet isn't closing, no unpair has run, and the Transfer is still paired
    await expect(unpair).toBeEnabled()
    await expect(sheetOf(page)).toHaveAttribute("data-state", "open")
    await page.keyboard.press("Escape")
    await expect(sheetOf(page)).toBeHidden()
    await expect(row).toContainText("Transfer · Saver")
  }
})

test("only a row that opens a sheet looks clickable: a Transfer's, or one with a rejected match", async ({
  page,
  network,
}) => {
  // Given a month with a paired Transfer and a rejected match
  const [received, transferred, out] = oneOutTwoIn()
  network.use(
    ...moneyThatPairs([
      ...pairedTransfer(),
      received,
      ...rejectedPairOf(out, transferred),
    ])
  )

  // When the user looks at its rows
  await page.goto("/")

  // Then each side of both shows the pointer over it, and no other does
  for (const name of [/· Saver.*1,500\.00/, /Not a transfer · Saver/])
    await expect(page.getByRole("row", { name })).toHaveCSS("cursor", "pointer")
  await expect(page.getByRole("row", { name: /Groceries/ })).not.toHaveCSS(
    "cursor",
    "pointer"
  )
})

test("a click on a row that is no Transfer gives it no focus, which would look like it opens", async ({
  page,
  network,
}) => {
  // Given a month with a plain transaction
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  const row = page.getByRole("row", { name: /Groceries/ })

  // When the user clicks it, and presses a key, which shows where the focus is
  await row.click()
  await page.keyboard.press("Shift")

  // Then it isn't on the row
  await expect(row).not.toBeFocused()
})

test("an unpaired Transfer's row that opens nothing has the focus until it leaves, and a later click doesn't give it back", async ({
  page,
  network,
}) => {
  // Given a Transfer just unpaired whose match was then paired with another, the focus on its row
  network.use(...moneyThatUnpairs(unpairedAndTaken()))
  await page.goto("/")
  const row = page.getByRole("row", { name: /Transfer to xx4021/ })
  await row.click()
  await sheetOf(page).getByRole("button", { name: "Unpair" }).click()
  await expect(row).toBeFocused()

  // When another window comes in front, which blurs the row though it stays the focused element
  await row.dispatchEvent("blur")

  // Then the row still has the focus
  await expect(row).toBeFocused()

  // When the user moves the focus on, and clicks the row
  await page.keyboard.press("Shift+Tab")

  // Then it goes to the control before the row, the chart's selected month
  await expect(page.getByRole("radio", { checked: true })).toBeFocused()

  // When the user clicks the row
  await row.click()

  // Then it doesn't take the focus
  await expect(row).not.toBeFocused()
})

test("a click with another mouse button held opens a Transfer's sheet, though its text is selected", async ({
  page,
  network,
}) => {
  // Given a Transfer's row with its text selected, as all text on the page
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  const row = page.getByRole("row", { name: /Transfer to xx4021/ })
  await row.scrollIntoViewIfNeeded()
  await page.keyboard.press("ControlOrMeta+a")

  // When the user presses the right button beside the table, and clicks the row with the left
  const { x, y } = centreOf((await row.boundingBox())!)
  await page.mouse.move(2, y)
  await page.mouse.down({ button: "right" })
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.up()

  // Then the sheet opens
  await expect(sheetOf(page)).toBeVisible()
})

test("text selected in a Transfer's row, to copy it, doesn't open its sheet", async ({
  page,
  network,
}) => {
  // Given a month with a paired Transfer
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  const row = page.getByRole("row", { name: /Transfer to xx4021/ })
  await row.scrollIntoViewIfNeeded()

  for (const text of ["Transfer to xx4021 NetBank", "1,500.00"]) {
    // When the user drags over its description, or its amount
    const box = (await row.getByText(text).boundingBox())!
    await page.mouse.move(box.x + 1, centreOf(box).y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 1, centreOf(box).y, { steps: 5 })
    await page.mouse.up()

    // Then no sheet is over it, and the text is selected
    await expect(page.getByRole("dialog")).toBeHidden()
    expect(await page.evaluate(() => String(getSelection())), text).not.toBe("")
  }

  // And Enter on its description still opens the sheet, and so does a plain click on the selected text
  await row.getByRole("button").focus()
  await page.keyboard.press("Enter")
  await expect(sheetOf(page)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(sheetOf(page)).toBeHidden()
  expect(await page.evaluate(() => String(getSelection()))).not.toBe("")
  await row.getByText("1,500.00").click()
  await expect(sheetOf(page)).toBeVisible()
})

test("a double-click on Unpair unpairs once, with no error", async ({
  page,
  network,
}) => {
  // Given a Transfer's sheet, slowed down as it closes, so an error would still show in it
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  await page.addStyleTag({
    content: `[data-slot="sheet-content"][data-state="closed"] { animation-duration: 20s !important }`,
  })
  const row = page.getByRole("row", {
    name: /Transfer to xx4021/,
    includeHidden: true, // As it is behind an open sheet.
  })
  await row.click()

  // When the user double-clicks Unpair, slowly enough for the first press to be answered
  await sheetOf(page)
    .getByRole("button", { name: "Unpair" })
    .dblclick({ delay: 150 })

  // Then the Transfer is unpaired, and the closing sheet says nothing went wrong
  await expect(row).toContainText("−1,500.00")
  await expect(sheetOf(page)).toHaveAttribute("data-state", "closed")
  await expect(sheetOf(page).getByRole("alert")).toBeHidden()
})

test("an unpaired Transfer can't be unpaired again while its sheet slides away", async ({
  page,
  network,
}) => {
  // Given a Transfer's sheet, slowed down as it closes
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  await page.addStyleTag({
    content: `[data-slot="sheet-content"][data-state="closed"] { animation-duration: 20s !important }`,
  })
  await page.getByRole("row", { name: /Transfer to xx4021/ }).click()
  const unpair = sheetOf(page).getByRole("button", { name: "Unpair" })

  // When the user unpairs it, and the sheet is on its way out
  await unpair.click()
  await expect(sheetOf(page)).toHaveAttribute("data-state", "closed")

  // Then Unpair takes no other press, which would be told it is no longer paired
  await expect(unpair).toBeDisabled()
})

test("a Transfer is unpaired by keyboard alone, from its row and back to it", async ({
  page,
  network,
}) => {
  // Given a month with a paired Transfer, its description focused
  network.use(...moneyThatUnpairs())
  await page.goto("/")
  const row = page.getByRole("row", { name: /Transfer to xx4021/ })
  await row.getByRole("button").focus()

  // When the user opens it, and tabs to Unpair
  await page.keyboard.press("Enter")
  const unpair = sheetOf(page).getByRole("button", { name: "Unpair" })
  await expect(unpair).toBeVisible()
  await expect(async () => {
    await page.keyboard.press("Tab")
    await expect(unpair).toBeFocused({ timeout: 100 })
  }).toPass()
  await page.keyboard.press("Enter")

  // Then the sheet closes on the row, which is money out again, its description focused as before
  await expect(sheetOf(page)).toBeHidden()
  await expect(row).toContainText("−1,500.00")
  await expect(row.getByRole("button")).toBeFocused()

  // And the month's card and the chart's total count it
  const moneyOut = (region: string) =>
    page
      .getByRole("region", { name: region })
      .getByRole("group", { name: "Money out" })
  await expect(moneyOut("December 2026")).toContainText("−2,073.45")
  await expect(moneyOut("Last 12 months")).toContainText("−2,153.45")
})

test("a Transfer's sheet is 448px wide, so its texts seldom wrap", async ({
  page,
  network,
}) => {
  // Given a Transfer
  network.use(...moneyThatUnpairs())
  await page.goto("/")

  // When the user opens it
  await page.getByRole("row", { name: /Transfer to xx4021/ }).click()

  // Then its sheet is as wide as the design doc says, once it has slid in
  await expect(sheetOf(page)).toBeInViewport({ ratio: 1 })
  const { width } = (await sheetOf(page).boundingBox())!
  expect(Math.abs(width - 448)).toBeLessThanOrEqual(1)
})

test("a sheet taller than the window scrolls to its Unpair", async ({
  page,
  network,
}) => {
  // Given a Transfer whose sheet doesn't fit in a low window
  network.use(...moneyThatUnpairs())
  await page.setViewportSize({ width: 1024, height: 320 })
  await page.goto("/")
  await page.getByRole("row", { name: /Transfer to xx4021/ }).click()
  const unpair = sheetOf(page).getByRole("button", { name: "Unpair" })
  await sheetOf(page).hover({ position: { x: 100, y: 100 } }) // Waits for it to have slid in.
  await expect(unpair).not.toBeInViewport({ ratio: 1 })

  // When the user turns the wheel over it
  await page.mouse.wheel(0, 1_000)

  // Then Unpair comes into view
  await expect(unpair).toBeInViewport({ ratio: 1 })
})

test("a long description and Account name wrap in the sheet, uncut, in the smallest window", async ({
  page,
  network,
}) => {
  // Given a window 1024px wide, enough transactions to scroll, and a Transfer whose description and
  // Accounts have long names, one with nowhere to break
  const longName = "Joint Offset Savings for the House and the Garden ".repeat(
    3
  )
  const longDescription = `Transfer to xx4021 ${"NetBankReference".repeat(8)}`
  const [out, into] = pairedTransfer({ ...everyday, id: 9, name: longName })
  network.use(
    handleMonthTransactions({
      body: [
        ...pairOf({ ...out, description: longDescription }, into),
        ...Array.from({ length: 30 }, (_, i) =>
          transaction(i + 101, "2026-12-01", `Coffee ${i + 1}`, -550)
        ),
      ],
    })
  )
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto("/")
  await expectToScroll(page)

  // When the user opens it
  await page.getByRole("row", { name: /NetBankReference/ }).click()

  // Then both texts are whole and inside the sheet, clear of their amounts
  const [first, second] = [0, 1].map((i) =>
    sheetOf(page).getByRole("listitem").nth(i)
  )
  await expect(first).toBeInViewport({ ratio: 1 })
  for (const [side, text, amount] of [
    [first, first.getByText(longDescription), "−1,500.00"],
    [second, second.getByText(longName.trim()), "+1,500.00"],
  ] as const) {
    expect(await isCutShort(side)).toBe(false)
    const box = (await text.boundingBox())!
    const figure = (await side.getByText(amount).boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(figure.x + 1)
    expect(box.height).toBeGreaterThan(figure.height * 1.5)
  }
  await expect(
    sheetOf(page).getByRole("button", { name: "Unpair" })
  ).toBeInViewport({ ratio: 1 })
})
