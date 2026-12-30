import type { Page } from "@playwright/test"

import {
  handleAmbiguousTransfers,
  handleRejectMatch,
} from "@/api/generated/msw.gen"

import { everyday } from "../test/mocks/handlers/accounts"
import {
  moneyThatPairs,
  oneOutTwoIn,
  transaction,
  twoOutTwoIn,
} from "../test/mocks/handlers/money-in-out"
import { backendUnavailable } from "../test/mocks/responses"
import { expectToScroll, isCutShort } from "./support/layout"
import { expect, test } from "./support/network"

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-20T09:30:00Z"))
})

/** Opens the screen, and the review's sheet. */
async function openReview(page: Page) {
  await page.goto("/")
  await page.getByRole("button", { name: "Review" }).click()
  const sheet = page.getByRole("dialog", {
    name: "Which of these are the same money?",
  })
  await expect(sheet).toBeVisible()
  return sheet
}

test("the amounts are paired by keyboard alone, from Review to the note in its place", async ({
  page,
  network,
}) => {
  // Given two amounts to pair, and Review focused
  network.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
  await page.goto("/")
  await page.getByRole("button", { name: "Review" }).focus()
  const sheet = page.getByRole("dialog")
  const press = async (name: RegExp | string) => {
    const button = sheet.getByRole("button", { name }).first()
    await expect(async () => {
      await page.keyboard.press("Tab")
      await expect(button).toBeFocused({ timeout: 100 })
    }).toPass()
    await page.keyboard.press("Enter")
  }

  // When the user opens it, and pairs the first amount and then the second
  await page.keyboard.press("Enter")
  await press(/To Rabo from savings/)
  await press(/Second top-up/)
  await press("Pair")
  await expect(sheet.getByRole("region")).toHaveCount(1)
  await press(/Transfer to xx4021/)
  await press(/Transfer from xx1187/)
  await press("Pair")

  // Then the sheet closes on the note, which has the focus
  await expect(sheet).toBeHidden()
  await expect(page.getByRole("status")).toBeFocused()

  // And the month's money out counts neither amount any more
  await expect(
    page.getByRole("row", { name: /Transfer to xx4021/ })
  ).toContainText("Transfer · Saver")
  await expect(
    page.getByRole("row", { name: /To Rabo from savings/ })
  ).toContainText("Transfer · Rabo")

  // And the note is gone once the user has left the screen
  await page.getByRole("link", { name: "Imports" }).click()
  await page.getByRole("link", { name: "Money in & out" }).click()
  await expect(
    page.getByRole("row", { name: /Transfer to xx4021/ })
  ).toBeVisible()
  await expect(page.getByRole("status")).toHaveCount(0)
})

test("a double-click on Review opens the sheet, and leaves it open with nothing chosen", async ({
  page,
  network,
}) => {
  // Given two amounts to pair
  network.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
  await page.goto("/")

  // When the user double-clicks Review
  await page.getByRole("button", { name: "Review" }).dblclick({ delay: 60 })

  // Then the sheet is open, not closing, with nothing chosen
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByRole("region")).toHaveCount(2)
  await expect(sheet).toHaveAttribute("data-state", "open")
  await expect(sheet.getByRole("button", { pressed: true })).toHaveCount(0)
})

test("long descriptions and Account names wrap in the review and its note, uncut, in the smallest window", async ({
  page,
  network,
}) => {
  // Given a window 1024px wide, a page long enough to scroll, and an amount whose texts are long,
  // one with nowhere to break
  const account = {
    ...everyday,
    id: 9,
    name: `Joint Offset Savings ${"HouseAndGarden".repeat(12)}`,
  }
  const description = `Transfer to xx4021 ${"NetBankReference".repeat(8)}`
  const [received, transferred, out] = oneOutTwoIn()
  network.use(
    ...moneyThatPairs([
      received,
      transferred,
      { ...out, account, description },
      ...Array.from({ length: 30 }, (_, i) =>
        transaction(i + 101, "2026-12-01", `Coffee ${i + 1}`, -550)
      ),
    ])
  )
  await page.setViewportSize({ width: 1024, height: 768 })
  const sheet = await openReview(page)
  await expectToScroll(page)

  // When the user looks at its two sides
  const long = sheet.getByRole("button", { name: /NetBankReference/ })
  const short = sheet.getByRole("button", { name: /Payment received/ })
  await expect(short).toBeInViewport({ ratio: 1 })

  // Then the long one is whole, beside the short one and clear of it
  await expect(long).toBeInViewport({ ratio: 1 })
  for (const text of [
    long,
    long.getByText(account.name),
    long.getByText(description),
  ])
    expect(await isCutShort(text)).toBe(false)
  const [left, right] = [
    (await long.boundingBox())!,
    (await short.boundingBox())!,
  ]
  expect(left.x + left.width).toBeLessThanOrEqual(right.x + 1)

  // And so is the note that names it
  await long.click()
  await short.click()
  await sheet.getByRole("button", { name: "Pair", exact: true }).click()
  await expect(sheet).toBeHidden()
  const note = page.getByRole("status")
  await expect(note).toBeInViewport({ ratio: 1 })
  expect(await isCutShort(note)).toBe(false)
})

test("the review's sheet has room for its two sides, 672px", async ({
  page,
  network,
}) => {
  // Given an amount to pair
  network.use(...moneyThatPairs(oneOutTwoIn()))

  // When the user opens the review
  const sheet = await openReview(page)

  // Then it is as wide as the design doc's exception for it, once it has slid in
  await expect(sheet).toBeInViewport({ ratio: 1 })
  const { width } = (await sheet.boundingBox())!
  expect(Math.abs(width - 672)).toBeLessThanOrEqual(1)
})

test("what Not a transfer can lead to is said beside the buttons, and what was done at the sheet's top", async ({
  page,
  network,
}) => {
  // Given the review of two amounts, with two chosen in the first
  network.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
  const sheet = await openReview(page)
  await expect(sheet).toBeInViewport({ ratio: 1 })
  const first = sheet.getByRole("region", { name: "$80.00" })
  await first.getByRole("button", { name: /To Rabo from savings/ }).click()
  await first.getByRole("button", { name: /Second top-up/ }).click()

  // Then the hint is on the buttons' line, after them
  const reject = first.getByRole("button", { name: "Not a transfer" })
  const button = (await reject.boundingBox())!
  const hint = (await first
    .getByText("Not a transfer can leave one match")
    .boundingBox())!
  expect(hint.x).toBeGreaterThanOrEqual(button.x + button.width - 1)
  expect(hint.y).toBeLessThan(button.y + button.height)
  expect(hint.y + hint.height).toBeGreaterThan(button.y)

  // When the user pairs them
  await first.getByRole("button", { name: "Pair", exact: true }).click()
  await expect(sheet.getByRole("region")).toHaveCount(1)

  // Then the note of it is above the amount that is left
  const note = (await sheet.getByRole("status").boundingBox())!
  const left = (await sheet.getByRole("region").boundingBox())!
  expect(note.y + note.height).toBeLessThanOrEqual(left.y + 1)
})

test("the page stays where the user scrolled it when the note shows later", async ({
  page,
  network,
}) => {
  // Given a month longer than the window, its only amount paired, and the sheet closed before a slow
  // backend says none is left
  const groceries = Array.from({ length: 40 }, (_, i) =>
    transaction(100 + i, "2026-12-05", `Groceries ${i}`, -(i + 1) * 100)
  )
  network.use(...moneyThatPairs([...oneOutTwoIn(), ...groceries]))
  const sheet = await openReview(page)
  let readAgain = () => {}
  network.use(
    handleAmbiguousTransfers(async () => {
      await new Promise<void>((resolve) => (readAgain = resolve))
      return undefined
    })
  )
  await sheet.getByRole("button", { name: /Transfer to xx4021/ }).click()
  await sheet.getByRole("button", { name: /Transfer from xx1187/ }).click()
  await sheet.getByRole("button", { name: "Pair", exact: true }).click()
  await expect(sheet.getByRole("status")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(sheet).toBeHidden()
  await expectToScroll(page)

  // When the user scrolls down with the mouse, and the note shows after that
  const review = page.getByRole("button", { name: "Review" })
  await expect(review).toBeFocused()
  await page.mouse.move(600, 400)
  await page.mouse.wheel(0, 5000)
  await expect(review).not.toBeInViewport()
  readAgain()
  await expect(review).toHaveCount(0)

  // Then it has the focus, and the page hasn't gone up to it
  const note = page.getByRole("status")
  await expect(note).toBeFocused()
  await expect(note).not.toBeInViewport()
})

test("leaving the screen while the review slides away raises no error", async ({
  page,
  network,
}) => {
  // Given the review, on a screen the user came to from Imports
  const errors: string[] = []
  page.on("pageerror", ({ message }) => errors.push(message))
  network.use(...moneyThatPairs(oneOutTwoIn()))
  await page.goto("/imports")
  await page.getByRole("link", { name: "Money in & out" }).click()
  await page.getByRole("button", { name: "Review" }).click()
  const sheet = page.getByRole("dialog")
  await expect(sheet).toBeInViewport({ ratio: 1 })

  // When the user closes it and goes back before it is gone
  await page.keyboard.press("Escape")
  await page.evaluate(() => history.back())
  await expect(
    page.getByRole("heading", { level: 1, name: "Imports" })
  ).toBeVisible()

  // Then nothing failed, also once the focus would have been given back
  await page.evaluate(() => new Promise((done) => setTimeout(done, 100)))
  expect(errors).toEqual([])
})

test("the review takes no answer while it slides away, which nothing would tell the outcome of", async ({
  page,
  network,
}) => {
  // Given the review of two amounts, two chosen in one, and slowed down as it closes
  network.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
  const sheet = await openReview(page)
  await page.addStyleTag({
    content: `[data-slot="sheet-content"][data-state="closed"] { animation-duration: 2s !important }`,
  })
  const last = sheet.getByRole("region", { name: "$500.00" })
  await last.getByRole("button", { name: /Transfer to xx4021/ }).click()
  await last.getByRole("button", { name: /Transfer from xx1187/ }).click()

  // When the user closes it, and presses Pair on its way out
  await page.keyboard.press("Escape")
  await expect(sheet).toHaveAttribute("data-state", "closed")
  // Forced, as Playwright waits for a button that moves to stand still.
  await last
    .getByRole("button", { name: "Pair", exact: true })
    .click({ force: true })

  // Then both amounts are still to pair once it is gone
  await expect(sheet).toBeHidden()
  await expect(page.getByRole("status")).toContainText("2 amounts")
})

test("an answer given at the end of a review taller than the window shows its failure there", async ({
  page,
  network,
}) => {
  // Given a review that doesn't fit in a low window, and a backend that fails a rejection
  network.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
  network.use(handleRejectMatch(() => backendUnavailable()))
  await page.setViewportSize({ width: 1024, height: 480 })
  const sheet = await openReview(page)
  const last = sheet.getByRole("region", { name: "$500.00" })
  const reject = last.getByRole("button", { name: "Not a transfer" })
  await expect(reject).not.toBeInViewport({ ratio: 1 })

  // When the user answers its last amount
  await last.getByRole("button", { name: /Transfer to xx4021/ }).click()
  await last.getByRole("button", { name: /Transfer from xx1187/ }).click()
  await reject.click()

  // Then the failure and its Retry are in view, without scrolling up to them
  await expect(sheet.getByRole("alert")).toBeInViewport({ ratio: 1 })
  await expect(sheet.getByRole("button", { name: "Retry" })).toBeInViewport({
    ratio: 1,
  })
})
