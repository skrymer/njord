import type { ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent, { type UserEvent } from "@testing-library/user-event"

import { pairTransfer } from "@/api/generated"
import { listAccountsOptions } from "@/api/generated/@tanstack/react-query.gen"
import {
  handleAmbiguousTransfers,
  handleListAccounts,
  handleMoneyInOut,
  handleMonthTransactions,
  handlePairTransfer,
  handleRejectMatch,
} from "@/api/generated/msw.gen"

import { importIntoEveryday } from "../../../test/import-csv"
import { importsThatGrow } from "../../../test/mocks/handlers/imports"
import {
  cannotPairReason,
  moneyThatPairs,
  oneOutTwoIn,
  rejectedPairOf,
  twoOutTwoIn,
} from "../../../test/mocks/handlers/money-in-out"
import { server } from "../../../test/mocks/node"
import { backendUnavailable } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { MoneyInOutScreen } from "./money-in-out-screen"

/** Opens the screen, with [beside] next to it, and the review's sheet. */
async function openReview(beside?: ReactNode) {
  const user = userEvent.setup()
  renderWithProviders(
    <>
      {beside}
      <MoneyInOutScreen />
    </>
  )
  await user.click(await screen.findByRole("button", { name: "Review" }))
  const sheet = await screen.findByRole("dialog", {
    name: "Which of these are the same money?",
  })
  return { user, sheet }
}

/** Chooses the transactions [descriptions] name in the group [amount]. */
async function choose(
  user: UserEvent,
  amount: HTMLElement,
  ...descriptions: RegExp[]
) {
  for (const name of descriptions)
    await user.click(within(amount).getByRole("button", { name }))
}

describe("the review of ambiguous Transfers", () => {
  beforeEach(() => {
    // Only the date: the queries' and Testing Library's timers run as usual.
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 11, 20, 9, 30))
  })
  afterEach(() => vi.useRealTimers())

  it("is offered by a banner that counts the amounts to pair, not their transactions", async () => {
    // Given 500.00 that could be a Transfer in two ways, and 80.00 that could be in four
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))

    // When the screen opens
    renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("region", { name: "December 2026" })

    // Then a banner says there are 2, and what they count as meanwhile
    await waitFor(() =>
      expect(screen.queryByRole("status")).toHaveTextContent(
        "2 amounts could be transfers in more than one wayThey count as money in or out until paired."
      )
    )
  })

  it("is offered whichever month is shown, with amounts of another month", async () => {
    // Given 500.00 of December that could be a Transfer in two ways
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user picks November, and presses Review
    await user.click(await screen.findByRole("combobox", { name: "Month" }))
    await user.click(screen.getByRole("option", { name: "November 2026" }))
    await screen.findByRole("region", { name: "November 2026" })
    expect(screen.queryByRole("status")).toHaveTextContent(/^1 amount /)
    await user.click(screen.getByRole("button", { name: "Review" }))

    // Then the sheet has December's amount
    expect(
      within(screen.getByRole("dialog")).queryByRole("region", {
        name: "$500.00",
      })
    ).toBeVisible()
  })

  it("is offered for one amount in the singular, and not at all when there is none", async () => {
    // Given one amount that could be a Transfer in two ways, and then none, as the baseline has
    server.use(...moneyThatPairs(oneOutTwoIn()))

    // When the screen opens on each
    const { unmount } = renderWithProviders(<MoneyInOutScreen />)
    await waitFor(() =>
      expect(screen.queryByRole("status")).toHaveTextContent(
        "1 amount could be a transfer in more than one wayIt counts as money in or out until paired."
      )
    )
    unmount()
    server.resetHandlers()
    renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("row", { name: /Groceries/ })

    // Then the second time there is no banner
    expect(screen.queryByText(/more than one way/)).not.toBeInTheDocument()
  })

  it("opens a sheet with a group for each amount, money out beside money in, each transaction once", async () => {
    // Given 80.00 out twice that fits either of two in, and 500.00 out that fits either of two in
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user presses Review
    await user.click(await screen.findByRole("button", { name: "Review" }))

    // Then a sheet lists each amount's transactions, newest first, on the side they are on
    const sheet = screen.queryByRole("dialog", {
      name: "Which of these are the same money?",
    })
    expect(sheet).toBeVisible()
    const listed = within(sheet!)
      .getAllByRole("region")
      .map((amount) => [
        within(amount).getByRole("heading").textContent,
        ...["Money out", "Money in"].map((side) =>
          within(within(amount).getByRole("group", { name: side }))
            .getAllByRole("button")
            .map((one) => one.textContent)
        ),
      ])
    expect(listed).toEqual([
      [
        "$80.00",
        [
          "Saver · 6 Dec 2026To Rabo from savings",
          "Everyday · 5 Dec 2026To Rabo",
        ],
        ["Rabo · 8 Dec 2026Second top-up", "Rabo · 7 Dec 2026First top-up"],
      ],
      [
        "$500.00",
        ["Everyday · 1 Dec 2026Transfer to xx4021"],
        [
          "Rabo · 3 Dec 2026Payment received",
          "Saver · 2 Dec 2026Transfer from xx1187",
        ],
      ],
    ])
  })

  it("lets the user choose one on each side that fit each other, and only then pair or reject them", async () => {
    // Given 80.00 out of Saver that only fits Rabo's second top-up, and out of Everyday that fits both
    const [second, first, ofSaver, ofEveryday] = twoOutTwoIn()
    server.use(
      ...moneyThatPairs([second, ofEveryday, ...rejectedPairOf(ofSaver, first)])
    )
    const { user, sheet } = await openReview()
    const button = (name: RegExp | string) =>
      within(sheet).getByRole("button", { name })

    // When the user chooses Saver's
    await user.click(button(/To Rabo from savings/))

    // Then it is chosen, only the second top-up can go with it, and there is nothing to pair yet
    expect(button(/To Rabo from savings/)).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    expect(button(/First top-up/)).toBeDisabled()
    expect(button(/Second top-up/)).toBeEnabled()
    expect(button("Pair")).toBeDisabled()
    expect(button("Not a transfer")).toBeDisabled()
    expect(sheet).toHaveTextContent("Choose one on each side.")

    // And with the second top-up chosen too, they can be paired or rejected
    await user.click(button(/Second top-up/))
    expect(button("Pair")).toBeEnabled()
    expect(button("Not a transfer")).toBeEnabled()
    expect(sheet).toHaveTextContent(
      "Not a transfer can leave one match, which njord then pairs."
    )

    // And choosing Saver's again clears it, so the first top-up can be chosen instead
    await user.click(button(/To Rabo from savings/))
    expect(button(/First top-up/)).toBeEnabled()
    expect(button("Pair")).toBeDisabled()
  })

  it("lets the user choose the money in first, which leaves only the money out that fits it", async () => {
    // Given 80.00 into Rabo twice, the first top-up of which only fits Everyday's money out
    const [second, first, ofSaver, ofEveryday] = twoOutTwoIn()
    server.use(
      ...moneyThatPairs([second, ofEveryday, ...rejectedPairOf(ofSaver, first)])
    )
    const { user, sheet } = await openReview()

    // When the user chooses the first top-up
    await choose(user, sheet, /First top-up/)

    // Then Saver's money out can't go with it, and Everyday's can
    expect(
      within(sheet).getByRole("button", { name: /To Rabo from savings/ })
    ).toBeDisabled()
    expect(
      within(sheet).getByRole("button", { name: /To Rabo$/ })
    ).toBeEnabled()
  })

  it("gives the focus back to Review when it is closed with amounts left", async () => {
    // Given the review of 500.00
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()

    // When the user closes it
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())

    // Then Review has the focus
    expect(screen.getByRole("button", { name: "Review" })).toHaveFocus()
  })

  it("takes a double-click on a transaction as choosing it, not as choosing and clearing it", async () => {
    // Given the review of 500.00
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()

    // When the user double-clicks its money out
    const out = within(sheet).getByRole("button", { name: /to xx4021/ })
    await user.dblClick(out)

    // Then it is chosen
    expect(out).toHaveAttribute("aria-pressed", "true")
  })

  it("pairs the two chosen, notes what njord then paired itself, and goes on with the next amount", async () => {
    // Given 80.00 out twice that fits either of two in, and 500.00 out that fits either of two in
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    const first = within(sheet).getByRole("region", { name: "$80.00" })

    // When the user pairs Saver's 80.00 with Rabo's second top-up
    await choose(user, first, /To Rabo from savings/, /Second top-up/)
    await user.click(within(first).getByRole("button", { name: "Pair" }))

    // Then a note names the two, and the two njord paired as only they were left
    await waitFor(() =>
      expect(within(sheet).queryByRole("status")).toHaveTextContent(
        "Paired: Saver, 6 Dec 2026 → Rabo, 8 Dec 2026" +
          "That left only one match, so njord paired it: Everyday, 5 Dec 2026 → Rabo, 7 Dec 2026. Wrong? Unpair it from its row, if the Month list has its month."
      )
    )

    // And only 500.00 is left, in the sheet and in the banner, and the month shows the Transfers
    await waitFor(() => expect(first).not.toBeInTheDocument())
    expect(within(sheet).getByRole("region", { name: "$500.00" })).toBeVisible()
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    expect(screen.getByRole("status")).toHaveTextContent(/^1 amount /)
    for (const [description, account] of [
      ["To Rabo from savings", "Rabo"],
      ["Second top-up", "Saver"],
      ["First top-up", "Everyday"],
    ])
      expect(
        screen.getByRole("row", { name: new RegExp(description) })
      ).toHaveTextContent(`${description}Transfer · ${account}`)
  })

  it("notes only the latest of two answers", async () => {
    // Given the review of two amounts, the first of them paired
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    const first = within(sheet).getByRole("region", { name: "$80.00" })
    await choose(user, first, /To Rabo from savings/, /Second top-up/)
    await user.click(within(first).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(first).not.toBeInTheDocument())

    // When the user pairs the second, the last
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())

    // Then the only note names the second amount's two, and none of the first's
    expect(screen.getByRole("status")).toHaveTextContent(
      /^Paired: Everyday, 1 Dec 2026 → Saver, 2 Dec 2026(Dismiss)?$/
    )
  })

  it("rejects the two chosen on Not a transfer, and says so, with what njord then paired", async () => {
    // Given 80.00 out twice that fits either of two in, and 500.00 out that fits either of two in
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    const last = within(sheet).getByRole("region", { name: "$500.00" })

    // When the user says 500.00 out of Everyday and into Saver are not a transfer
    await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(
      within(last).getByRole("button", { name: "Not a transfer" })
    )

    // Then the note names the two, and that Everyday's is paired with Rabo's
    await waitFor(() =>
      expect(within(sheet).queryByRole("status")).toHaveTextContent(
        "Not a transfer: Everyday, 1 Dec 2026 → Saver, 2 Dec 2026" +
          "That left only one match, so njord paired it: Everyday, 1 Dec 2026 → Rabo, 3 Dec 2026."
      )
    )

    // And its amount is gone from the sheet
    await waitFor(() => expect(last).not.toBeInTheDocument())
  })

  it("keeps the note of an answer while the user chooses in the next amount", async () => {
    // Given the review of two amounts, the first of them paired
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    const first = within(sheet).getByRole("region", { name: "$80.00" })
    await choose(user, first, /To Rabo from savings/, /Second top-up/)
    await user.click(within(first).getByRole("button", { name: "Pair" }))
    await waitFor(() =>
      expect(
        within(sheet).getByRole("button", { name: /Transfer to xx4021/ })
      ).toBeEnabled()
    )

    // When the user chooses one of the second
    await choose(user, sheet, /Transfer to xx4021/)

    // Then the note still says what was paired
    expect(within(sheet).queryByRole("status")).toHaveTextContent(
      /^Paired: Saver, 6 Dec 2026/
    )
  })

  it("still shows what was chosen in a later amount once an earlier one is answered", async () => {
    // Given the review of two amounts, with two chosen in the second
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    const [first, last] = within(sheet).getAllByRole("region")
    await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)

    // When the user pairs two of the first, which leaves only the second
    await choose(user, first, /To Rabo from savings/, /Second top-up/)
    await user.click(within(first).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(first).not.toBeInTheDocument())

    // Then the two are still shown as chosen
    expect(
      within(sheet)
        .queryAllByRole("button", { pressed: true })
        .map((one) => one.textContent)
    ).toEqual([
      "Everyday · 1 Dec 2026Transfer to xx4021",
      "Saver · 2 Dec 2026Transfer from xx1187",
    ])
  })

  it("closes after the last amount, its note in the banner's place until it is dismissed", async () => {
    // Given 500.00 that fits either of two, the only amount left to pair
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()

    // When the user pairs it
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))

    // Then the sheet is gone, and the note is on the screen, focused, with no banner
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    const note = screen.getByRole("status")
    expect(note).toHaveTextContent(
      "Paired: Everyday, 1 Dec 2026 → Saver, 2 Dec 2026"
    )
    expect(note).toHaveFocus()
    expect(screen.queryByText(/more than one way/)).not.toBeInTheDocument()

    // And it goes when the user dismisses it
    await user.click(within(note).getByRole("button", { name: "Dismiss" }))
    expect(note).not.toBeInTheDocument()
  })

  it("gives the screen's heading the focus when the note is dismissed with nothing left to pair", async () => {
    // Given the note of the last amount, on the screen
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())

    // When the user dismisses it, and its button goes with it
    await user.click(screen.getByRole("button", { name: "Dismiss" }))

    // Then the heading has the focus, as there is no Review
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
  })

  it("offers an amount that comes while the note shows, beside the note", async () => {
    // Given the note of the last amount, on the screen
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())

    // When the user imports a file, after which 80.00 could be a Transfer in more than one way
    server.use(...importsThatGrow(), ...moneyThatPairs(twoOutTwoIn()))
    await importIntoEveryday(user)
    await screen.findByRole("row", { name: /First top-up/ })

    // Then the banner offers it, below the note
    expect(
      screen.queryAllByRole("status").map((one) => one.textContent)
    ).toEqual([
      expect.stringMatching(/^Paired: Everyday/),
      expect.stringMatching(/^1 amount /),
    ])
  })

  it("gives Review the focus when the note beside it is dismissed", async () => {
    // Given the note of the last amount, and beside it an amount that came with a file since
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    server.use(...importsThatGrow(), ...moneyThatPairs(twoOutTwoIn()))
    await importIntoEveryday(user)
    const review = await screen.findByRole("button", { name: "Review" })

    // When the user dismisses the note
    await user.click(screen.getByRole("button", { name: "Dismiss" }))

    // Then Review has the focus
    expect(review).toHaveFocus()
  })

  it("says when an answer failed, keeps the two chosen, and sends it again on retry", async () => {
    // Given 500.00 that fits either of two, and a backend that fails the first rejection
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    server.use(handleRejectMatch(() => backendUnavailable(), { once: true }))

    // When the user says two of them are not a transfer
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(
      within(sheet).getByRole("button", { name: "Not a transfer" })
    )

    // Then the sheet says it wasn't saved, with the two still chosen
    await waitFor(() =>
      expect(within(sheet).queryByRole("alert")).toHaveAccessibleName(
        "Your answer wasn't saved"
      )
    )
    expect(
      within(sheet)
        .getAllByRole("button", { pressed: true })
        .map((one) => one.textContent)
    ).toEqual([
      "Everyday · 1 Dec 2026Transfer to xx4021",
      "Saver · 2 Dec 2026Transfer from xx1187",
    ])

    // And a retry rejects them, which closes the sheet on its note
    await user.click(within(sheet).getByRole("button", { name: "Retry" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    expect(screen.getByRole("status")).toHaveTextContent(/^Not a transfer: /)
  })

  it("offers no Retry of the last answer once the user has chosen others", async () => {
    // Given 500.00 that fits either of two, and a pairing that failed
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    server.use(handlePairTransfer(() => backendUnavailable(), { once: true }))
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("button", { name: "Retry" })

    // When the user chooses the other money in instead
    await choose(user, sheet, /Payment received/)

    // Then the failure and its Retry are gone, and Pair pairs the two chosen now
    expect(within(sheet).queryByRole("button", { name: "Retry" })).toBeNull()
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    expect(screen.getByRole("status")).toHaveTextContent(
      /^Paired: Everyday, 1 Dec 2026 → Rabo, 3 Dec 2026/
    )
  })

  it("offers no Retry of the last answer once the user has cleared its money out", async () => {
    // Given 500.00 that fits either of two, and a pairing that failed
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    server.use(handlePairTransfer(() => backendUnavailable()))
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("button", { name: "Retry" })

    // When the user presses the money out again, which clears it
    await choose(user, sheet, /Transfer to xx4021/)

    // Then the failure and its Retry are gone
    expect(within(sheet).queryByRole("button", { name: "Retry" })).toBeNull()
  })

  it("stays open saying why when the two were paired elsewhere, with the amounts read again and no Retry", async () => {
    // Given the review of 500.00, the only amount, which has been paired since it was read
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await pairTransfer({ path: { outId: 31, intoId: 33 } })

    // When the user pairs its money out with the other money in
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))

    // Then the sheet says why, with the amount gone, and nothing to retry
    expect(await within(sheet).findByRole("alert")).toHaveTextContent(
      cannotPairReason
    )
    await waitFor(() =>
      expect(within(sheet).queryByRole("region")).not.toBeInTheDocument()
    )
    expect(sheet).toBeVisible()
    expect(within(sheet).queryByRole("button", { name: "Retry" })).toBeNull()

    // And the reason is still there once nothing is left
    expect(within(sheet).queryByRole("alert")).toHaveTextContent(
      cannotPairReason
    )
  })

  it("closes when it is opened again after a refusal, and nothing turns out to be left", async () => {
    // Given the only amount refused, as it was paired elsewhere, and a backend slow to say none is left
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await pairTransfer({ path: { outId: 31, intoId: 33 } })
    let readAgain = () => {}
    server.use(
      handleAmbiguousTransfers(async () => {
        await new Promise<void>((resolve) => (readAgain = resolve))
        return undefined
      })
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("alert")

    // When the user closes the sheet and opens it again, and only then it is read
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    await user.click(screen.getByRole("button", { name: "Review" }))
    const again = screen.getByRole("dialog")
    readAgain()
    await waitFor(() =>
      expect(within(again).queryByRole("region")).not.toBeInTheDocument()
    )

    // Then there is no empty sheet
    await waitFor(() => expect(again).not.toBeInTheDocument())
  })

  it("stays open while an answer is sent, though the amounts read meanwhile are none, and says why it is refused", async () => {
    // Given the only amount, paired in another window, and a backend slow to refuse the user's answer
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await pairTransfer({ path: { outId: 31, intoId: 33 } })
    let refuse = () => {}
    server.use(
      handlePairTransfer(async () => {
        await new Promise<void>((resolve) => (refuse = resolve))
        return undefined
      })
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))

    // When the user comes back to the window, which reads that none is left
    window.dispatchEvent(new Event("visibilitychange"))
    await waitFor(() =>
      expect(within(sheet).queryByRole("region")).not.toBeInTheDocument()
    )

    // Then the sheet is still open, and says why once the answer is refused
    expect(sheet).toHaveAttribute("data-state", "open")
    refuse()
    expect(await within(sheet).findByRole("alert")).toHaveTextContent(
      cannotPairReason
    )
  })

  it("leaves the focus on the screen's heading when it is closed with nothing left to pair", async () => {
    // Given the review of the only amount, refused as it was paired elsewhere, so none is left
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await pairTransfer({ path: { outId: 31, intoId: 33 } })
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() =>
      expect(within(sheet).queryByRole("region")).not.toBeInTheDocument()
    )

    // When the user closes it
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())

    // Then the heading has the focus, as Review is gone
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
  })

  it("keeps the focus in the sheet when a refusal leaves nothing to pair in it", async () => {
    // Given the review of the only amount, which was paired elsewhere
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await pairTransfer({ path: { outId: 31, intoId: 33 } })

    // When the user pairs it, is refused, and the amount goes with the button that had the focus
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() =>
      expect(within(sheet).queryByRole("region")).not.toBeInTheDocument()
    )

    // Then Tab goes on in the sheet, to its Close, and not on the screen behind it
    await user.tab()
    expect(within(sheet).getByRole("button", { name: "Close" })).toHaveFocus()
  })

  it("gives the screen's heading the focus when Review goes after a refusal that left nothing to pair", async () => {
    // Given the only amount refused, as it was paired elsewhere, and the sheet closed before a slow
    // backend says none is left
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await pairTransfer({ path: { outId: 31, intoId: 33 } })
    let readAgain = () => {}
    server.use(
      handleAmbiguousTransfers(async () => {
        await new Promise<void>((resolve) => (readAgain = resolve))
        return undefined
      })
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("alert")
    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Review" })).toHaveFocus()
    )

    // When it is read, and Review goes
    readAgain()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Review" })).toBeNull()
    )

    // Then the heading has the focus
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
  })

  it("leaves the focus alone when Review comes back after a refusal", async () => {
    // Given the only amount refused, as it was paired elsewhere, the sheet closed with Review gone,
    // and the user on plain text since, so nothing has the focus
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    await pairTransfer({ path: { outId: 31, intoId: 33 } })
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() =>
      expect(within(sheet).queryByRole("region")).not.toBeInTheDocument()
    )
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    await user.click(document.body)
    expect(document.body).toHaveFocus()

    // When another amount comes from outside the screen, and is read as the window comes back
    server.use(...moneyThatPairs(twoOutTwoIn()))
    window.dispatchEvent(new Event("visibilitychange"))
    await screen.findByRole("button", { name: "Review" })

    // Then the heading hasn't taken the focus
    expect(document.body).toHaveFocus()
  })

  it("leaves the screen's heading out of what Tab reaches", async () => {
    // Given the screen with an amount to pair
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("button", { name: "Review" })

    // When the user presses Tab from the page's start
    await user.tab()

    // Then the first control has the focus, not the heading before it
    expect(screen.getByRole("combobox", { name: "Month" })).toHaveFocus()
  })

  it("shows nothing of itself while the amounts load, with the rest of the screen there", async () => {
    // Given a backend that never answers which amounts there are to pair
    server.use(...moneyThatPairs(oneOutTwoIn()))
    server.use(handleAmbiguousTransfers(() => new Promise<never>(() => {})))

    // When the screen's months and transactions are there
    renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("row", { name: /Transfer to xx4021/ })

    // Then there is no banner, no Review and no error
    expect(screen.queryByText(/more than one way/)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Review" })).toBeNull()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("fails to load as the screen does, whose Retry reads it again", async () => {
    // Given a backend that fails the first read of the amounts to pair
    server.use(...moneyThatPairs(oneOutTwoIn()))
    server.use(
      handleAmbiguousTransfers(() => backendUnavailable(), { once: true })
    )
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the screen's months are there
    await screen.findByRole("region", { name: "December 2026" })

    // Then the screen's error says so, with no banner
    await waitFor(() =>
      expect(screen.queryByRole("alert")).toHaveAccessibleName(
        "Money in & out couldn't load"
      )
    )
    expect(screen.queryByText(/more than one way/)).not.toBeInTheDocument()

    // And its Retry brings the banner instead
    await user.click(screen.getByRole("button", { name: "Retry" }))
    expect(await screen.findByText(/more than one way/)).toBeVisible()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("closes on its note when the answer worked but the screen couldn't be read again", async () => {
    // Given the review of two amounts, and a backend that fails to read them again
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    server.use(
      handleAmbiguousTransfers(() => backendUnavailable(), { once: true })
    )
    const last = within(sheet).getByRole("region", { name: "$500.00" })

    // When the user pairs one of the two
    await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(last).getByRole("button", { name: "Pair" }))

    // Then the sheet closes on the screen's error, with the note where the banner had an old count
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    expect(screen.getByRole("alert")).toHaveAccessibleName(
      "Money in & out couldn't load"
    )
    expect(screen.getByRole("status")).toHaveTextContent(/^Paired: Everyday/)

    // And once it is read again and the note dismissed, the banner has the amount left
    await user.click(screen.getByRole("button", { name: "Retry" }))
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    )
    await user.click(screen.getByRole("button", { name: "Dismiss" }))
    expect(screen.getByRole("status")).toHaveTextContent(/^1 amount /)
  })

  it.each([
    ["the months", handleMoneyInOut],
    ["the month's transactions", handleMonthTransactions],
  ])(
    "closes on its note, with an amount left, when %s couldn't be read again",
    async (_, handleFigures) => {
      // Given the review of two amounts, and a backend that fails to read the figures again
      server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
      const { user, sheet } = await openReview()
      server.use(handleFigures(() => backendUnavailable()))
      const last = within(sheet).getByRole("region", { name: "$500.00" })

      // When the user pairs one of the two
      await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)
      await user.click(within(last).getByRole("button", { name: "Pair" }))

      // Then the sheet closes on the load error and the note, over the old figures
      await waitFor(() => expect(sheet).not.toBeInTheDocument())
      expect(screen.getByRole("alert")).toHaveAccessibleName(/couldn't load$/)
      const [note, banner] = screen.getAllByRole("status")
      expect(note).toHaveTextContent(/^Paired: Everyday/)
      expect(banner).toHaveTextContent(/^1 amount /)
      expect(
        screen.getByRole("row", { name: /Transfer to xx4021/ })
      ).toBeVisible()
    }
  )

  it("goes on with the next amount when only what is beside the screen couldn't be read again", async () => {
    // Given the review of two amounts, beside the Accounts, which a backend fails to read again
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    function Accounts() {
      const { isError } = useQuery(listAccountsOptions())
      return isError && <p>No Accounts</p>
    }
    const { user, sheet } = await openReview(<Accounts />)
    server.use(handleListAccounts(() => backendUnavailable()))
    const last = within(sheet).getByRole("region", { name: "$500.00" })

    // When the user pairs one of the two
    await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(last).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(last).not.toBeInTheDocument())
    await screen.findByText("No Accounts")

    // Then the other can be answered in the sheet
    await waitFor(() =>
      expect(
        within(sheet).getByRole("button", { name: /First top-up/ })
      ).toBeEnabled()
    )
    expect(sheet).toBeVisible()
  })

  it("still offers the amounts read before when a later read of them fails", async () => {
    // Given the screen with an amount to pair, and a backend that then fails to read them
    server.use(...importsThatGrow(), ...moneyThatPairs(oneOutTwoIn()))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("button", { name: "Review" })
    server.use(handleAmbiguousTransfers(() => backendUnavailable()))

    // When an import has the screen read again
    await importIntoEveryday(user)

    // Then the banner is there under the load error
    await waitFor(() =>
      expect(screen.queryByRole("alert")).toHaveAccessibleName(
        "Money in & out couldn't load"
      )
    )
    expect(screen.queryByRole("status")).toHaveTextContent(/^1 amount /)
  })

  it("fails at nothing when the screen is left, and what it read forgotten, before all is read again", async () => {
    // Given an answer that worked, beside the Accounts, which a backend is slow to read again
    const failures: unknown[] = []
    const onFailure = (reason: unknown) => failures.push(reason)
    process.on("unhandledRejection", onFailure)
    onTestFinished(() => {
      process.off("unhandledRejection", onFailure)
    })
    function Accounts() {
      const queryClient = useQueryClient()
      const { isError } = useQuery(listAccountsOptions())
      return (
        <button onClick={() => queryClient.removeQueries({ type: "inactive" })}>
          {isError ? "No Accounts" : "Forget"}
        </button>
      )
    }
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const user = userEvent.setup()
    const { rerender } = renderWithProviders(
      <>
        <Accounts />
        <MoneyInOutScreen />
      </>
    )
    await user.click(await screen.findByRole("button", { name: "Review" }))
    const sheet = await screen.findByRole("dialog")
    let answerAccounts = () => {}
    server.use(
      handleListAccounts(async () => {
        await new Promise<void>((resolve) => (answerAccounts = resolve))
        return backendUnavailable()
      })
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("status")

    // When the user leaves the screen, its figures leave the cache, and the Accounts are answered
    rerender(<Accounts />)
    await user.click(await screen.findByRole("button", { name: "Forget" }))
    answerAccounts()
    await screen.findByRole("button", { name: "No Accounts" })

    // Then nothing failed
    expect(failures).toEqual([])
  })

  it("takes no other answer until the amounts are read again, but can be closed meanwhile", async () => {
    // Given the review of two amounts, and a backend that never answers the next read of them
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    server.use(handleAmbiguousTransfers(() => new Promise<never>(() => {})))
    const last = within(sheet).getByRole("region", { name: "$500.00" })

    // When the user pairs two, and that is done
    await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(last).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("status")

    // Then none of the old amounts can be answered
    expect(within(last).getByRole("button", { name: "Pair" })).toBeDisabled()
    expect(
      within(sheet).getByRole("button", { name: /First top-up/ })
    ).toBeDisabled()

    // And the sheet closes
    await user.click(within(sheet).getByRole("button", { name: "Close" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
  })

  it("keeps the last answer's note when it is closed and opened again before all is read again", async () => {
    // Given the review of the only amount, and a backend that is slow to read what is left
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    let readAgain = () => {}
    server.use(
      handleAmbiguousTransfers(async () => {
        await new Promise<void>((resolve) => (readAgain = resolve))
        return undefined
      })
    )

    // When the user pairs two, closes the sheet and presses Review meanwhile, and all is then read
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("status")
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    await user.click(screen.getByRole("button", { name: "Review" }))
    const again = await screen.findByRole("dialog")
    readAgain()
    await waitFor(() => expect(again).not.toBeInTheDocument())

    // Then the note says what was paired
    expect(screen.queryByRole("status")).toHaveTextContent(
      /^Paired: Everyday, 1 Dec 2026 → Saver/
    )
  })

  it("says nothing of a failed answer when it is opened again before all is read again", async () => {
    // Given a pairing that failed, and a backend that never answers what is left
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    server.use(
      handlePairTransfer(() => backendUnavailable()),
      handleAmbiguousTransfers(() => new Promise<never>(() => {}))
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("alert")

    // When the user closes the sheet and presses Review
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    await user.click(screen.getByRole("button", { name: "Review" }))

    // Then the failure is gone
    expect(
      within(screen.getByRole("dialog")).queryByRole("alert")
    ).not.toBeInTheDocument()
  })

  it("stays open on the last answer until the months are read again too, and then gives the note the focus", async () => {
    // Given the review of the only amount, and a backend slow with the months
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    let readMonths = () => {}
    server.use(
      handleMoneyInOut(async () => {
        await new Promise<void>((resolve) => (readMonths = resolve))
        return undefined
      })
    )

    // When the user pairs it, and none is left before the months are read
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await waitFor(() =>
      expect(within(sheet).queryByRole("region")).not.toBeInTheDocument()
    )

    // Then the sheet is still open, on what was paired
    expect(sheet).toHaveAttribute("data-state", "open")
    expect(within(sheet).getByRole("status")).toHaveTextContent(/^Paired:/)

    // And it closes on the note once they are read
    readMonths()
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    expect(screen.getByRole("status")).toHaveFocus()
  })

  it("gives the note the focus when it replaces a Review that had it", async () => {
    // Given the only amount paired, and the sheet closed before a slow backend says none is left
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    let readAgain = () => {}
    server.use(
      handleAmbiguousTransfers(async () => {
        await new Promise<void>((resolve) => (readAgain = resolve))
        return undefined
      })
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("status")
    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Review" })).toHaveFocus()
    )

    // When it is read, and Review goes
    readAgain()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Review" })).toBeNull()
    )

    // Then the note in its place has the focus
    expect(screen.getByRole("status")).toHaveFocus()
  })

  it("gives the note the focus when Review went before the rest was read", async () => {
    // Given the only amount paired, and the sheet closed before a backend slow to say none is left, and
    // slower with the months
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    let readAgain = () => {}
    let readMonths = () => {}
    server.use(
      handleAmbiguousTransfers(async () => {
        await new Promise<void>((resolve) => (readAgain = resolve))
        return undefined
      }),
      handleMoneyInOut(async () => {
        await new Promise<void>((resolve) => (readMonths = resolve))
        return undefined
      })
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("status")
    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Review" })).toHaveFocus()
    )

    // When Review goes, and the months are read after it
    readAgain()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Review" })).toBeNull()
    )
    readMonths()

    // Then the note has the focus
    const note = await screen.findByRole("status")
    expect(note).toHaveFocus()
  })

  it("leaves the focus on Review when the note shows beside it, with an amount left", async () => {
    // Given one of two amounts paired, the sheet closed before all is read again, and months that can't be
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    let readAgain = () => {}
    server.use(
      handleMoneyInOut(() => backendUnavailable()),
      handleAmbiguousTransfers(async () => {
        await new Promise<void>((resolve) => (readAgain = resolve))
        return undefined
      })
    )
    const last = within(sheet).getByRole("region", { name: "$500.00" })
    await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(last).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("status")
    await user.keyboard("{Escape}")
    const review = await screen.findByRole("button", { name: "Review" })
    await waitFor(() => expect(review).toHaveFocus())

    // When the amounts are read, one of them left, and the note shows
    readAgain()
    await screen.findByText("Paired:")

    // Then Review still has the focus
    expect(screen.getByText(/^1 amount could be/)).toBeVisible()
    expect(review).toHaveFocus()
  })

  it("leaves the focus where the user moved it when the note shows later", async () => {
    // Given the only amount paired, and the sheet closed before a slow backend says none is left
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    let readAgain = () => {}
    server.use(
      handleAmbiguousTransfers(async () => {
        await new Promise<void>((resolve) => (readAgain = resolve))
        return undefined
      })
    )
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("status")
    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Review" })).toHaveFocus()
    )

    // When the user goes on to Import CSV, and the note shows after that
    await user.tab({ shift: true })
    const importCsv = screen.getByRole("button", { name: "Import CSV" })
    expect(importCsv).toHaveFocus()
    readAgain()
    await screen.findByText("Paired:")
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Review" })).toBeNull()
    )

    // Then the focus is still there
    expect(importCsv).toHaveFocus()
  })

  it("says only what the last answer did: a failure replaces the note, and closing it clears both", async () => {
    // Given the review of two amounts, the first of them paired, and then a backend that fails
    server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
    const { user, sheet } = await openReview()
    const first = within(sheet).getByRole("region", { name: "$80.00" })
    await choose(user, first, /To Rabo from savings/, /Second top-up/)
    await user.click(within(first).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(first).not.toBeInTheDocument())
    server.use(handlePairTransfer(() => backendUnavailable()))

    // When the pairing of the second amount fails
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("alert")

    // Then the first amount's note is gone
    expect(within(sheet).queryByRole("status")).not.toBeInTheDocument()

    // And a sheet opened again says nothing of the failure
    await user.click(within(sheet).getByRole("button", { name: "Close" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    await user.click(screen.getByRole("button", { name: "Review" }))
    expect(
      within(screen.getByRole("dialog")).queryByRole("alert")
    ).not.toBeInTheDocument()
  })

  it("says nothing of a failed Not a transfer either, once it is opened again", async () => {
    // Given the review of 500.00, and a rejection that failed
    server.use(...moneyThatPairs(oneOutTwoIn()))
    const { user, sheet } = await openReview()
    server.use(handleRejectMatch(() => backendUnavailable()))
    await choose(user, sheet, /Transfer to xx4021/, /Transfer from xx1187/)
    await user.click(
      within(sheet).getByRole("button", { name: "Not a transfer" })
    )
    await within(sheet).findByRole("alert")

    // When the user closes the sheet and presses Review
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    await user.click(screen.getByRole("button", { name: "Review" }))

    // Then the failure is gone
    expect(
      within(screen.getByRole("dialog")).queryByRole("alert")
    ).not.toBeInTheDocument()
  })

  it.each(["Pair", "Not a transfer"])(
    "can't be closed, nor anything in it pressed, while a %s is sent",
    async (answer) => {
      // Given the review of two amounts, and a backend that never answers
      server.use(...moneyThatPairs([...twoOutTwoIn(), ...oneOutTwoIn()]))
      const { user, sheet } = await openReview()
      server.use(
        handlePairTransfer(() => new Promise<never>(() => {})),
        handleRejectMatch(() => new Promise<never>(() => {}))
      )
      const last = within(sheet).getByRole("region", { name: "$500.00" })

      // When the user answers for two, and then presses Escape
      await choose(user, last, /Transfer to xx4021/, /Transfer from xx1187/)
      await user.click(within(last).getByRole("button", { name: answer }))
      await waitFor(() =>
        expect(
          within(sheet).getByRole("button", { name: /First top-up/ })
        ).toBeDisabled()
      )
      for (const one of within(sheet).getAllByRole("button"))
        expect(one).toBeDisabled()
      await user.keyboard("{Escape}")

      // Then the sheet is still open, with no Close
      expect(sheet).toBeVisible()
      expect(within(sheet).queryByRole("button", { name: "Close" })).toBeNull()
    }
  )
})
