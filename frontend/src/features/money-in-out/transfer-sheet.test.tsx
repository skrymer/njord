import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { unpairTransfer } from "@/api/generated"
import {
  handleMoneyInOut,
  handleMonthTransactions,
  handleUnpairTransfer,
} from "@/api/generated/msw.gen"

import {
  moneyThatUnpairs,
  notPairedReason,
  pairOf,
  pairedTransfer,
  transaction,
  unpairedAndTaken,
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

/** Opens the Money in & out screen, and the sheet of December's Transfer from Everyday to Saver. */
async function openSheet() {
  const user = userEvent.setup()
  renderWithProviders(<MoneyInOutScreen />)
  await user.click(await rowOf(/Transfer to xx4021 NetBank/))
  const sheet = await screen.findByRole("dialog", { name: "Transfer" })
  return { user, sheet }
}

describe("a Transfer's sheet", () => {
  beforeEach(() => {
    // Only the date: the queries' and Testing Library's timers run as usual.
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 11, 20, 9, 30))
  })
  afterEach(() => vi.useRealTimers())

  it("opens from anywhere on either side's row, with both sides, money out first", async () => {
    // Given December has a Transfer from Everyday to Saver
    server.use(...moneyThatUnpairs())
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user clicks the amount of the side that is money in
    const row = await rowOf(/Transfer from xx1187/)
    await user.click(cellIn(row, "Amount (AUD)"))

    // Then a sheet shows each side's description, Account, date and signed amount
    const sheet = screen.queryByRole("dialog", { name: "Transfer" })
    expect(sheet).toBeVisible()
    expect(
      within(sheet!)
        .getAllByRole("listitem")
        .map((side) => side.textContent)
    ).toEqual([
      "Transfer to xx4021 NetBankEveryday · 8 Dec 2026−1,500.00",
      "Transfer from xx1187Saver · 8 Dec 2026+1,500.00",
    ])
  })

  it("unpairs the Transfer at one click, and closes on the month with both sides counted again", async () => {
    // Given the sheet of December's Transfer of 1,500.00, opened from its money in
    server.use(...moneyThatUnpairs())
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await user.click(await rowOf(/Transfer from xx1187/))

    // When the user presses Unpair
    await user.click(screen.getByRole("button", { name: "Unpair" }))

    // Then the sheet is gone, and both rows are signed and no Transfer
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    const out = await rowOf(/Transfer to xx4021 NetBank/)
    await waitFor(() =>
      expect(cellIn(out, "Amount (AUD)")).toHaveTextContent("−1,500.00")
    )
    expect(cellIn(out, "Description")).toHaveTextContent(
      /Not a transfer · Saver$/
    )
    const into = await rowOf(/Transfer from xx1187/)
    expect(cellIn(into, "Amount (AUD)")).toHaveTextContent("+1,500.00")

    // And December's figures count both
    const december = within(
      screen.getByRole("region", { name: "December 2026" })
    )
    await waitFor(() =>
      expect(
        december.getByRole("group", { name: "Money in" })
      ).toHaveTextContent("+6,520.00")
    )
    expect(
      december.getByRole("group", { name: "Money out" })
    ).toHaveTextContent("−2,073.45")
  })

  it("can't be closed, nor the Transfer unpaired again, while the unpair runs, the month still behind it", async () => {
    // Given a Transfer's sheet, and a backend that never answers an unpair
    server.use(...moneyThatUnpairs())
    const { user, sheet } = await openSheet()
    server.use(handleUnpairTransfer(() => new Promise<never>(() => {})))
    const rows = screen.getAllByRole("row", { hidden: true })
    const asRead = rows.map((row) => row.textContent)

    // When the user presses Unpair, and then Escape
    const unpair = within(sheet).getByRole("button", { name: "Unpair" })
    await user.click(unpair)
    await waitFor(() => expect(unpair).toBeDisabled())
    await user.keyboard("{Escape}")

    // Then the sheet is still open, with no Close
    expect(sheet).toBeVisible()
    expect(
      within(sheet).queryByRole("button", { name: "Close" })
    ).not.toBeInTheDocument()

    // And every row behind it is still shown as it was read, the Transfer's too
    expect(asRead.join()).toContain("Transfer · Saver")
    expect(
      screen.getAllByRole("row", { hidden: true }).map((row) => row.textContent)
    ).toEqual(asRead)
    rows.forEach((row) => expect(row).toBeVisible())
  })

  it("says when an unpair failed, the Transfer still paired, and unpairs it on retry", async () => {
    // Given a Transfer's sheet, and a backend that fails the first unpair
    server.use(...moneyThatUnpairs())
    const { user, sheet } = await openSheet()
    server.use(handleUnpairTransfer(() => backendUnavailable(), { once: true }))

    // When the user presses Unpair
    await user.click(within(sheet).getByRole("button", { name: "Unpair" }))

    // Then the sheet stays, saying it wasn't unpaired
    await waitFor(() =>
      expect(within(sheet).queryByRole("alert")).toHaveAccessibleName(
        "The Transfer wasn't unpaired"
      )
    )

    // And a retry unpairs it, which closes the sheet
    await user.click(within(sheet).getByRole("button", { name: "Retry" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    const out = await rowOf(/Transfer to xx4021 NetBank/)
    await waitFor(() =>
      expect(cellIn(out, "Amount (AUD)")).toHaveTextContent("−1,500.00")
    )
  })

  it("stays open saying so when the Transfer was unpaired elsewhere, with neither Retry nor Unpair", async () => {
    // Given a Transfer's sheet, and a backend where it has been unpaired since the month was read
    server.use(...moneyThatUnpairs())
    const { user, sheet } = await openSheet()
    await unpairTransfer({ path: { outId: 22, intoId: 21 } })

    // When the user presses Unpair, and the month is read again
    await user.click(within(sheet).getByRole("button", { name: "Unpair" }))
    const banner = await within(sheet).findByRole("alert")
    await waitFor(() =>
      expect(
        screen.getByRole("row", {
          name: /Transfer to xx4021 NetBank/,
          hidden: true,
        })
      ).toHaveTextContent("−1,500.00")
    )

    // Then the sheet still says why, and offers neither
    expect(banner).toBeVisible()
    expect(banner).toHaveTextContent(notPairedReason)
    expect(
      within(sheet).queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument()
    expect(
      within(sheet).queryByRole("button", { name: "Unpair" })
    ).not.toBeInTheDocument()
    expect(sheet).not.toHaveTextContent("Not a transfer?")
  })

  it("opens by keyboard from the row's description, which has the focus again once it is closed", async () => {
    // Given December has a Transfer from Everyday to Saver
    server.use(...moneyThatUnpairs())
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    const row = await rowOf(/Transfer to xx4021 NetBank/)
    const description = within(row).queryByRole("button", {
      name: "Transfer to xx4021 NetBank",
    })

    // When the user presses Enter on it, and then Escape
    description?.focus()
    await user.keyboard("{Enter}")
    const opened = screen.queryByRole("dialog", { name: "Transfer" })
    await user.keyboard("{Escape}")

    // Then the sheet opened, and the focus is back on the description
    expect(opened).not.toBeNull()
    await waitFor(() => expect(description).toHaveFocus())
    // And no row but a Transfer's has one
    expect(
      within(await rowOf(/Groceries/)).queryByRole("button")
    ).not.toBeInTheDocument()
  })

  it("is reached by Tab from the row's description, and Tab stops on no row itself", async () => {
    // Given December has a Transfer from Everyday to Saver, among other transactions
    server.use(...moneyThatUnpairs())
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    const row = await rowOf(/Transfer to xx4021 NetBank/)
    const description = within(row).getByRole("button")
    const stops = [description, ...screen.getAllByRole("row")]

    // When the user tabs to its description, and on through the screen until back there
    const stoppedAt: HTMLElement[] = []
    while (stoppedAt.filter((stop) => stop === description).length < 2) {
      await user.tab()
      stoppedAt.push(...stops.filter((stop) => stop.matches(":focus")))
    }

    // Then no row was a stop on the way
    expect(stoppedAt).toEqual([description, description])
  })

  it("opens with the focus on itself, so a doubled Enter on the row doesn't unpair it unread", async () => {
    // Given December has a Transfer from Everyday to Saver, its description focused
    server.use(...moneyThatUnpairs())
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    const row = await rowOf(/Transfer to xx4021 NetBank/)
    within(row).getByRole("button").focus()

    // When the user presses Enter twice
    await user.keyboard("{Enter}{Enter}")

    // Then the sheet is open and has the focus, and nothing was unpaired
    const sheet = screen.queryByRole("dialog", { name: "Transfer" })
    expect(sheet).not.toBeNull()
    expect(sheet).toHaveFocus()
    expect(within(sheet!).getByRole("button", { name: "Unpair" })).toBeEnabled()
  })

  it("puts the focus back on the row's description once it is unpaired, which opens the rejected match", async () => {
    // Given a Transfer's sheet
    server.use(...moneyThatUnpairs())
    const { user, sheet } = await openSheet()

    // When the user unpairs it, and the month is read again
    await user.click(within(sheet).getByRole("button", { name: "Unpair" }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    const row = await rowOf(/Transfer to xx4021 NetBank/)
    await waitFor(() =>
      expect(cellIn(row, "Amount (AUD)")).toHaveTextContent("−1,500.00")
    )

    // Then the focus is on its description
    expect(within(row).getByRole("button")).toHaveFocus()
  })

  it("moves the focus to the row of a Transfer unpaired elsewhere, closed before the month is read again, once it opens nothing", async () => {
    // Given a refused unpair, its money in taken since, and a backend that holds the month's next read until let go
    server.use(...moneyThatUnpairs(unpairedAndTaken()))
    const { user, sheet } = await openSheet()
    await unpairTransfer({ path: { outId: 22, intoId: 21 } })
    let letGo = () => {}
    const held = new Promise<void>((resolve) => (letGo = resolve))
    server.use(
      handleMonthTransactions(async () => {
        await held
        return undefined // on to the backend above
      })
    )
    await user.click(within(sheet).getByRole("button", { name: "Unpair" }))
    await within(sheet).findByRole("alert")

    // When the user closes the sheet, and the month then comes
    await user.keyboard("{Escape}")
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    letGo()
    const row = await rowOf(/Transfer to xx4021 NetBank/)
    await waitFor(() =>
      expect(cellIn(row, "Amount (AUD)")).toHaveTextContent("−1,500.00")
    )

    // Then the focus is on its row
    expect(row).toHaveFocus()
  })

  it("moves the focus to the row when its Transfer turns out unpaired, the answer to the unpair lost", async () => {
    // Given an unpair that worked though its answer never came, its money in taken since, and a backend that
    // holds the month's next read
    server.use(...moneyThatUnpairs(unpairedAndTaken()))
    const { user, sheet } = await openSheet()
    const row = screen.getByRole<HTMLTableRowElement>("row", {
      name: /Transfer to xx4021 NetBank/,
      hidden: true,
    })
    let letGo = () => {}
    const held = new Promise<void>((resolve) => (letGo = resolve))
    server.use(
      handleUnpairTransfer(() => backendUnavailable(), { once: true }),
      handleMonthTransactions(async () => {
        await held
        return undefined // on to the backend above
      })
    )
    await user.click(within(sheet).getByRole("button", { name: "Unpair" }))
    await within(sheet).findByRole("alert")
    await unpairTransfer({ path: { outId: 22, intoId: 21 } })

    // When the user closes the sheet, with the focus back on the description, and the month then comes
    await user.keyboard("{Escape}")
    await waitFor(() => expect(within(row).getByRole("button")).toHaveFocus())
    letGo()
    await waitFor(() =>
      expect(cellIn(row, "Amount (AUD)")).toHaveTextContent("−1,500.00")
    )

    // Then the focus is on its row
    expect(row).toHaveFocus()
  })

  it("closes on the last figures, under the load error, when they can't be read again", async () => {
    // Given a Transfer's sheet, and a backend that can't read the figures again
    server.use(...moneyThatUnpairs())
    const { user, sheet } = await openSheet()
    server.use(
      handleMoneyInOut(() => backendUnavailable()),
      handleMonthTransactions(() => backendUnavailable())
    )

    // When the user unpairs it
    await user.click(within(sheet).getByRole("button", { name: "Unpair" }))

    // Then the sheet is gone, and the old figures stay under the screen's load error
    expect(
      await screen.findByRole("alert", { name: "Money in & out couldn't load" })
    ).toBeVisible()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    const december = screen.getByRole("region", { name: "December 2026" })
    expect(
      within(december).getByRole("group", { name: "Net" })
    ).toHaveTextContent("+4,446.55")
    expect(await rowOf(/Transfer to xx4021 NetBank/)).toBeVisible()
  })

  it("closes when the row pairs with another transaction at once, its label naming the new Account", async () => {
    // Given a Transfer's sheet, and a backend that pairs its money out with Rabo once it is unpaired
    const [out, into] = pairedTransfer()
    const rabo = transaction(23, "2026-12-09", "From Everyday", 150_000, {
      ...into.account,
      id: 3,
      name: "Rabo",
    })
    server.use(
      ...moneyThatUnpairs([...pairOf(out, rabo), { ...into, transfer: null }])
    )
    const { user, sheet } = await openSheet()

    // When the user unpairs it
    await user.click(within(sheet).getByRole("button", { name: "Unpair" }))

    // Then the sheet is gone, and the row, its description focused, is a Transfer with Rabo
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    const row = await rowOf(/Transfer to xx4021 NetBank/)
    await waitFor(() =>
      expect(cellIn(row, "Description")).toHaveTextContent(/Transfer · Rabo$/)
    )
    expect(within(row).getByRole("button")).toHaveFocus()
  })

  it("says what a Transfer is, and what unpairing it does", async () => {
    // Given December has a Transfer from Everyday to Saver
    server.use(...moneyThatUnpairs())

    // When the user opens its sheet
    const { sheet } = await openSheet()

    // Then it says why it isn't counted, and what unpairing changes
    expect(sheet).toHaveAccessibleDescription(
      "Money moved between your own Accounts, so it counts as neither in nor out."
    )
    expect(sheet).toHaveTextContent(
      "Not a transfer? Both will count as money in or out again, and njord won't pair these two with each other again."
    )
  })
})
