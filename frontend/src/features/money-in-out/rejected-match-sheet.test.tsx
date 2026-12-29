import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { pairTransfer } from "@/api/generated"
import { handlePairTransfer } from "@/api/generated/msw.gen"

import {
  cannotPairReason,
  moneyThatPairs,
  unpairedTransfer,
} from "../../../test/mocks/handlers/money-in-out"
import { server } from "../../../test/mocks/node"
import { backendUnavailable } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { cellIn } from "../../../test/table"
import { MoneyInOutScreen } from "./money-in-out-screen"

/** The row of December's transaction [description] names. */
function rowOf(description: RegExp) {
  return screen.findByRole<HTMLTableRowElement>("row", { name: description })
}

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
