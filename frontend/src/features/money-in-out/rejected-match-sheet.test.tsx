import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { pairTransfer } from "@/api/generated"
import { handlePairTransfer } from "@/api/generated/msw.gen"

import {
  cannotPairReason,
  moneyThatPairs,
  oneOutRejectedWithTwo,
  rejectedPairOf,
  twoOutTwoIn,
  unpairedTransfer,
} from "../../../test/mocks/handlers/money-in-out"
import { server } from "../../../test/mocks/node"
import { backendUnavailable, problem } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { cellIn, rowOf } from "../../../test/table"
import { MoneyInOutScreen } from "./money-in-out-screen"

/** Opens the screen, and the sheet of the match rejected for December's money out of Everyday. */
async function openSheet() {
  const user = userEvent.setup()
  renderWithProviders(<MoneyInOutScreen />)
  await user.click(await rowOf(/Transfer to xx4021 NetBank/))
  const sheet = await screen.findByRole("dialog", { name: "Not a transfer" })
  return { user, sheet }
}

describe("a transaction whose match the user rejected", () => {
  beforeEach(() => {
    // Only the date: the queries' and Testing Library's timers run as usual.
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 11, 20, 9, 30))
  })
  afterEach(() => vi.useRealTimers())

  it("is labelled Not a transfer with the match's Account, and still counts in or out", async () => {
    // Given 1,500.00 from Everyday to Saver that the user unpaired
    server.use(...moneyThatPairs(unpairedTransfer()))

    // When the screen opens on it
    renderWithProviders(<MoneyInOutScreen />)

    // Then each side names the other's Account, and its amount has its sign
    const out = await rowOf(/Transfer to xx4021 NetBank/)
    const into = await rowOf(/Transfer from xx1187/)
    expect(cellIn(out, "Description")).toHaveTextContent(
      /Not a transfer · Saver$/
    )
    expect(cellIn(out, "Amount (AUD)")).toHaveTextContent("−1,500.00")
    expect(cellIn(into, "Description")).toHaveTextContent(
      /Not a transfer · Everyday$/
    )
  })

  it("names an Account once, though matches with two of its transactions were rejected", async () => {
    // Given 80.00 out of Saver, whose matches with both of Rabo's were rejected
    const [second, first, ofSaver] = twoOutTwoIn()
    const rejected = [second, first].map((of) => rejectedPairOf(ofSaver, of))
    server.use(
      ...moneyThatPairs([
        ...rejected.map(([, into]) => into),
        {
          ...ofSaver,
          rejectedMatches: rejected.flatMap(([out]) => out.rejectedMatches),
        },
      ])
    )

    // When the screen opens on it
    renderWithProviders(<MoneyInOutScreen />)

    // Then its label has Rabo once
    const row = await rowOf(/To Rabo from savings/)
    expect(cellIn(row, "Description")).toHaveTextContent(
      /Not a transfer · Rabo$/
    )
  })

  it("opens a sheet from its row with the match, which Pair makes a Transfer after all", async () => {
    // Given 1,500.00 from Everyday to Saver that the user unpaired
    server.use(...moneyThatPairs(unpairedTransfer()))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user clicks the amount of the side that is money in
    const row = await rowOf(/Transfer from xx1187/)
    await user.click(cellIn(row, "Amount (AUD)"))

    // Then a sheet shows the two, the row's own first
    const sheet = screen.queryByRole("dialog", { name: "Not a transfer" })
    expect(sheet).toBeVisible()
    expect(
      within(sheet!)
        .getAllByRole("listitem")
        .map((side) => side.textContent)
    ).toEqual([
      "Transfer from xx1187Saver · 8 Dec 2026+1,500.00",
      "Transfer to xx4021 NetBankEveryday · 8 Dec 2026−1,500.00Pair",
    ])

    // And Pair closes it on the month, where both are a Transfer's sides
    await user.click(within(sheet!).getByRole("button", { name: "Pair" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    await waitFor(() =>
      expect(cellIn(row, "Description")).toHaveTextContent(
        /Transfer from xx1187Transfer · Everyday$/
      )
    )
    expect(
      cellIn(await rowOf(/Transfer to xx4021 NetBank/), "Amount (AUD)")
    ).toHaveTextContent(/^1,500\.00$/)
  })

  it("stays open on a note when njord then paired two others itself", async () => {
    // Given 80.00 whose rejected match, once paired, leaves two others with only each other
    const [second, first, ofSaver, ofEveryday] = twoOutTwoIn()
    server.use(
      ...moneyThatPairs([second, ofEveryday, ...rejectedPairOf(ofSaver, first)])
    )
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await user.click(await rowOf(/To Rabo from savings/))
    const sheet = await screen.findByRole("dialog", { name: "Not a transfer" })

    // When the user pairs it
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))

    // Then the sheet names the two, and the two njord paired, with nothing more to pair
    await waitFor(() =>
      expect(within(sheet).queryByRole("status")).toHaveTextContent(
        /^Paired: Saver, 6 Dec 2026 → Rabo, 7 Dec 2026That left only one match, so njord paired it: Everyday, 5 Dec 2026 → Rabo, 8 Dec 2026\./
      )
    )
    expect(within(sheet).queryByRole("button", { name: "Pair" })).toBeNull()

    // And it is still open once the month is read again, with all four labelled as Transfers
    await waitFor(() =>
      expect(screen.getAllByText("Transfer ·")).toHaveLength(4)
    )
    expect(sheet).toBeVisible()
  })

  it("stays open on that note from the money in's row too, until it is closed", async () => {
    // Given 80.00 whose rejected match, once paired, leaves two others with only each other
    const [second, first, ofSaver, ofEveryday] = twoOutTwoIn()
    server.use(
      ...moneyThatPairs([second, ofEveryday, ...rejectedPairOf(ofSaver, first)])
    )
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await user.click(await rowOf(/First top-up/))
    const sheet = await screen.findByRole("dialog", { name: "Not a transfer" })

    // When the user pairs it from its money in
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))

    // Then the sheet names the two, money out first, and Escape closes it
    await waitFor(() =>
      expect(within(sheet).queryByRole("status")).toHaveTextContent(
        /^Paired: Saver, 6 Dec 2026 → Rabo, 7 Dec 2026That left only one match/
      )
    )
    expect(within(sheet).queryByRole("button", { name: "Close" })).toBeVisible()
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
  })

  it("says when the pairing failed, and pairs the two on retry", async () => {
    // Given the sheet of a rejected match, and a backend that fails the first pairing
    server.use(...moneyThatPairs(unpairedTransfer()))
    const { user, sheet } = await openSheet()
    server.use(handlePairTransfer(() => backendUnavailable(), { once: true }))

    // When the user presses Pair
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))

    // Then the sheet stays, saying the two weren't paired
    await waitFor(() =>
      expect(within(sheet).queryByRole("alert")).toHaveAccessibleName(
        "The two weren't paired"
      )
    )

    // And a retry pairs them, which closes the sheet
    await user.click(within(sheet).getByRole("button", { name: "Retry" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
  })

  it("stays open saying so when one of the two was paired elsewhere, with neither Retry nor Pair", async () => {
    // Given the sheet of a rejected match, whose two have been paired since the month was read
    server.use(...moneyThatPairs(unpairedTransfer()))
    const { user, sheet } = await openSheet()
    await pairTransfer({ path: { outId: 22, intoId: 21 } })

    // When the user presses Pair
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))

    // Then the sheet says why, and offers neither
    expect(await within(sheet).findByRole("alert")).toHaveTextContent(
      cannotPairReason
    )
    expect(within(sheet).queryByRole("button", { name: "Retry" })).toBeNull()
    expect(within(sheet).queryByRole("button", { name: "Pair" })).toBeNull()
  })

  it("offers no Pair from the money in's row either, once one of the two was paired elsewhere", async () => {
    // Given the sheet of a rejected match, opened from its money in, and the match refused
    server.use(...moneyThatPairs(unpairedTransfer()))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await user.click(await rowOf(/Transfer from xx1187/))
    const sheet = await screen.findByRole("dialog", { name: "Not a transfer" })
    server.use(handlePairTransfer(() => problem(409, cannotPairReason)))

    // When the user pairs it
    await user.click(within(sheet).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("alert")

    // Then it is offered no more
    expect(within(sheet).queryByRole("button", { name: "Pair" })).toBeNull()
  })

  it("still offers Pair on the other matches once one of them is refused", async () => {
    // Given 500.00 out of Everyday whose matches with Rabo's and Saver's were both rejected
    server.use(...moneyThatPairs(oneOutRejectedWithTwo()))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await user.click(await rowOf(/Transfer to xx4021/))
    const sheet = await screen.findByRole("dialog", { name: "Not a transfer" })
    server.use(
      handlePairTransfer(() => problem(409, cannotPairReason), { once: true })
    )
    const [, refused, other] = within(sheet).getAllByRole("listitem")

    // When pairing with the first is refused, as it was paired elsewhere
    await user.click(within(refused).getByRole("button", { name: "Pair" }))
    await within(sheet).findByRole("alert")

    // Then only the second can still be paired
    expect(within(refused).queryByRole("button", { name: "Pair" })).toBeNull()
    const left = within(other).queryByRole("button", { name: "Pair" })
    expect(left).toBeInTheDocument()
    expect(left).toBeEnabled()
  })

  it("can't be closed, nor its two paired again, while the pairing runs", async () => {
    // Given the sheet of a rejected match, and a backend that never answers a pairing
    server.use(...moneyThatPairs(unpairedTransfer()))
    const { user, sheet } = await openSheet()
    server.use(handlePairTransfer(() => new Promise<never>(() => {})))

    // When the user presses Pair, and then Escape
    const pair = within(sheet).getByRole("button", { name: "Pair" })
    await user.click(pair)
    await waitFor(() => expect(pair).toBeDisabled())
    await user.keyboard("{Escape}")

    // Then the sheet is still open, with no Close
    expect(sheet).toBeVisible()
    expect(within(sheet).queryByRole("button", { name: "Close" })).toBeNull()
  })
})
