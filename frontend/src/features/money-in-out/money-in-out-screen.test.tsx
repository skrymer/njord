import "../../../test/node-uploads"

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { format } from "date-fns"

import {
  handleMoneyInOut,
  handleMonthTransactions,
} from "@/api/generated/msw.gen"

import {
  moneyThatGrowsOnImport,
  pairedTransfer,
} from "../../../test/mocks/handlers/money-in-out"
import { server } from "../../../test/mocks/node"
import { backendUnavailable, problem } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { cellIn } from "../../../test/table"
import { MoneyInOutScreen } from "./money-in-out-screen"

/** A backend that never answers for the transactions of [months], as `yyyy-MM`. */
function neverAnswering(...months: string[]) {
  return handleMonthTransactions(({ request }) =>
    months.includes(new URL(request.url).searchParams.get("month") ?? "")
      ? new Promise<undefined>(() => {})
      : undefined
  )
}

/** The screen on December, its rows listed. */
async function openOnDecember() {
  renderWithProviders(<MoneyInOutScreen />)
  await screen.findByRole("cell", { name: "Rent" })
}

/** Picks [month] in the month list by keyboard. By hand: user-event hangs once the clock stops. */
function pick(month: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Month" }), {
    key: "ArrowDown",
  })
  fireEvent.keyDown(screen.getByRole("option", { name: month }), {
    key: "Enter",
  })
}

/** Stops the clock, so a test moves it on by hand. */
function stopClock() {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] })
}

describe("the Money in & out screen", () => {
  beforeEach(() => {
    // Only the date: the queries' and Testing Library's timers run as usual.
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 11, 20, 9, 30))
  })
  afterEach(() => vi.useRealTimers())

  it("moves on to the new month within a minute of midnight", async () => {
    // Given the screen open at 23:59:30 on 31 December 2026
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] })
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 30))
    renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("region", { name: "December 2026" })

    // When a minute passes, into 1 January 2027
    act(() => vi.advanceTimersByTime(60_000))

    // Then the screen shows January 2027
    expect(
      await screen.findByRole("region", { name: "January 2027" })
    ).toBeVisible()
  })

  it("keeps the last day's months on screen, under the error, when the new day's fail to load", async () => {
    // Given the screen open at 23:59:30 on 31 December 2026, and a backend that fails 1 January 2027
    server.use(
      handleMoneyInOut(({ request }) =>
        new URL(request.url).searchParams.get("today") === "2027-01-01"
          ? backendUnavailable()
          : undefined
      )
    )
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] })
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 30))
    renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("region", { name: "December 2026" })

    // When a minute passes, into 1 January 2027
    act(() => vi.advanceTimersByTime(60_000))

    // Then the error says so, and December's figures stay below it
    expect(
      await screen.findByRole("alert", { name: "Money in & out couldn't load" })
    ).toBeVisible()
    expect(screen.getByRole("region", { name: "December 2026" })).toBeVisible()
  })

  it("stops reading the day once the screen is left", async () => {
    // Given the screen open, reading the day every minute
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] })
    vi.setSystemTime(new Date(2026, 11, 20, 9, 30))
    const { unmount } = renderWithProviders(<MoneyInOutScreen />)
    await screen.findByRole("region", { name: "December 2026" })
    // jsdom's animation frames run on an interval of their own, so count from here
    const open = vi.getTimerCount()

    // When the user leaves it
    unmount()

    // Then its own timer is stopped
    expect(vi.getTimerCount()).toBe(open - 1)
  })

  it("opens on the current month, with its Money in, Money out and Net", async () => {
    // Given December 2026 has 5,020.00 in and 573.45 out
    // When the screen opens on 20 December 2026
    renderWithProviders(<MoneyInOutScreen />)

    // Then the stat cards show December's figures, signed
    const figures = await screen.findByRole("region", { name: "December 2026" })
    expect(
      within(figures).getByRole("group", { name: "Money in" })
    ).toHaveTextContent("+5,020.00")
    expect(
      within(figures).getByRole("group", { name: "Money out" })
    ).toHaveTextContent("−573.45")
    expect(
      within(figures).getByRole("group", { name: "Net" })
    ).toHaveTextContent("+4,446.55")
  })

  it("shows the 12 months' Net, Money in and Money out together, whichever month is chosen", async () => {
    // Given December has 5,020.00 in and 573.45 out, and November 80.00 out
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user chooses November
    await user.click(await screen.findByRole("combobox", { name: "Month" }))
    await user.click(screen.getByRole("option", { name: "November 2026" }))

    // Then the 12 months' totals still count both months
    const year = within(screen.getByRole("region", { name: "Last 12 months" }))
    const shown = ["Net", "Money in", "Money out"].map(
      (name) => year.queryByRole("group", { name })?.textContent
    )
    expect(shown).toEqual([
      expect.stringContaining("+4,366.55"),
      expect.stringContaining("+5,020.00"),
      expect.stringContaining("−653.45"),
    ])
  })

  it("offers the 12 months ending with the current one, and shows the one chosen", async () => {
    // Given the screen open on 20 December 2026
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user opens the month list and picks November
    await user.click(await screen.findByRole("combobox", { name: "Month" }))
    const options = screen.getAllByRole("option").map((o) => o.textContent)
    await user.click(screen.getByRole("option", { name: "November 2026" }))

    // Then it offered January to December 2026, newest first, and the cards show November
    expect(options).toEqual(
      [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(
        (m) => `${format(new Date(2026, m - 1), "MMMM")} 2026`
      )
    )
    const figures = await screen.findByRole("region", { name: "November 2026" })
    expect(
      within(figures).getByRole("group", { name: "Money out" })
    ).toHaveTextContent("−80.00")
    expect(
      screen.queryByRole("region", { name: "December 2026" })
    ).not.toBeInTheDocument()
  })

  it("lists the month's transactions across all Accounts, newest first as the backend sends them", async () => {
    // Given December 2026 has rent from Saver and three transactions on Everyday
    // When the screen opens on it
    renderWithProviders(<MoneyInOutScreen />)

    // Then each is a row with its date, description, Account and signed amount
    const table = await screen.findByRole("table", {
      name: "December 2026's transactions",
    })
    await within(table).findByRole("cell", { name: "Rent" })
    const [header, ...rows] = within(table).getAllByRole("row")
    expect(
      within(header)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent)
    ).toEqual(["Date", "Description", "Account", "Amount (AUD)"])
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole("cell")
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ["9 Dec", "Rent", "Saver", "−450.00"],
      ["5 Dec", "Refund Acme", "Everyday", "+20.00"],
      ["3 Dec", "Groceries", "Everyday", "−123.45"],
      ["1 Dec", "Salary Acme Pty", "Everyday", "+5,000.00"],
    ])
  })

  it("marks each side of a paired Transfer with the other Account, its amount with no sign", async () => {
    // Given December has a Transfer from Everyday to Saver and nothing else
    server.use(handleMonthTransactions({ body: pairedTransfer() }))

    // When the screen opens on it
    renderWithProviders(<MoneyInOutScreen />)

    // Then each side names the other's Account, keeps its own in its column, and is neither in nor out
    const out = await screen.findByRole("row", {
      name: /Transfer to xx4021 NetBank/,
    })
    const into = screen.getByRole("row", { name: /Transfer from xx1187/ })
    expect(cellIn(out, "Description")).toHaveTextContent(/Transfer · Saver$/)
    expect(cellIn(out, "Account")).toHaveTextContent(/^Everyday$/)
    expect(cellIn(out, "Amount (AUD)")).toHaveTextContent(/^1,500\.00$/)
    expect(cellIn(into, "Description")).toHaveTextContent(
      /Transfer · Everyday$/
    )
    expect(cellIn(into, "Account")).toHaveTextContent(/^Saver$/)
    expect(cellIn(into, "Amount (AUD)")).toHaveTextContent(/^1,500\.00$/)
  })

  it("says the months are loading until they come, rather than showing a blank screen", async () => {
    // Given a backend that holds the months until let go
    let letGo!: () => void
    const held = new Promise<void>((resolve) => (letGo = resolve))
    server.use(
      handleMoneyInOut(async () => {
        await held
        return undefined // on to the baseline
      })
    )

    // When the screen opens
    renderWithProviders(<MoneyInOutScreen />)

    // Then it says the months are loading, and shows December's figures once they come
    expect(
      await screen.findByRole("status", { name: "Loading Money in & out" })
    ).toBeVisible()
    letGo()
    expect(
      await screen.findByRole("region", { name: "December 2026" })
    ).toBeVisible()
    expect(
      screen.queryByRole("status", { name: "Loading Money in & out" })
    ).not.toBeInTheDocument()
  })

  it("says a month's transactions are loading until they come, rather than showing it empty", async () => {
    // Given a backend that holds December's transactions until let go
    let letGo!: () => void
    const held = new Promise<void>((resolve) => (letGo = resolve))
    server.use(
      handleMonthTransactions(async () => {
        await held
        return undefined // on to the baseline
      })
    )

    // When the screen opens on December
    renderWithProviders(<MoneyInOutScreen />)

    // Then its table says the transactions are loading, not that there are none, and lists them
    // once they come
    const table = await screen.findByRole("table", {
      name: "December 2026's transactions",
    })
    expect(
      within(table).getByRole("status", {
        name: "Loading December 2026's transactions",
      })
    ).toBeVisible()
    expect(
      within(table).queryByText("No transactions this month")
    ).not.toBeInTheDocument()
    letGo()
    expect(
      await within(table).findByRole("cell", { name: "Rent" })
    ).toBeVisible()
    expect(within(table).queryByRole("status")).not.toBeInTheDocument()
  })

  it("keeps the table's rows while another month's load, for just under 0.3 seconds", async () => {
    // Given December's rows on screen, and a backend that never answers for November
    server.use(neverAnswering("2026-11"))
    await openOnDecember()

    // When the user picks November, and 299 ms pass
    stopClock()
    pick("November 2026")
    act(() => vi.advanceTimersByTime(299))

    // Then November's figures show, over the rows that were there, with no placeholder
    expect(screen.getByRole("region", { name: "November 2026" })).toBeVisible()
    expect(screen.getByRole("cell", { name: "Rent" })).toBeVisible()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("marks the table busy while the last month's rows stand in for the chosen month's", async () => {
    // Given December's rows on screen, and a backend that never answers for November
    server.use(neverAnswering("2026-11"))
    await openOnDecember()

    // When the user picks November
    stopClock()
    pick("November 2026")

    // Then November's table is busy, so a screen reader doesn't read December's rows as its own
    expect(
      screen.getByRole("table", { name: "November 2026's transactions" })
    ).toHaveAttribute("aria-busy", "true")
  })

  it("says another month's rows are loading once they take 0.3 seconds, rather than showing the last month's", async () => {
    // Given December's rows on screen, and a backend that never answers for November
    server.use(neverAnswering("2026-11"))
    await openOnDecember()

    // When the user picks November, and 300 ms pass
    stopClock()
    pick("November 2026")
    act(() => vi.advanceTimersByTime(300))

    // Then the table says November's are loading, and December's rows are gone
    expect(
      screen.getByRole("status", {
        name: "Loading November 2026's transactions",
      })
    ).toBeVisible()
    expect(screen.queryByRole("cell", { name: "Rent" })).not.toBeInTheDocument()
  })

  it("marks the table busy no longer once the chosen month's own rows are listed", async () => {
    // Given December's rows on screen
    await openOnDecember()

    // When the user picks November, and its rows come
    pick("November 2026")
    await screen.findByRole("cell", { name: "Fuel" })

    // Then its table is no longer busy, so a screen reader reads them
    expect(
      screen.getByRole("table", { name: "November 2026's transactions" })
    ).toHaveAttribute("aria-busy", "false")
  })

  it("keeps the same rows in place at a second change of month, long after the first", async () => {
    // Given November picked and its rows listed more than 0.3 seconds ago, and a backend that never answers for October
    server.use(neverAnswering("2026-10"))
    await openOnDecember()
    pick("November 2026")
    const fuel = await screen.findByRole("cell", { name: "Fuel" })
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)))

    // When the user picks October
    pick("October 2026")

    // Then November's rows are the ones that were there, never taken away
    expect(fuel).toBeVisible()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("keeps the rows for a month picked just as they have been on screen for 0.3 seconds", async () => {
    // Given December's rows just back on screen from November's, October in the open month list, and a backend that never answers for it
    server.use(neverAnswering("2026-10"))
    await openOnDecember()
    pick("November 2026")
    await screen.findByRole("cell", { name: "Fuel" })
    stopClock()
    pick("December 2026")
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Month" }), {
      key: "ArrowDown",
    })
    const october = screen.getByRole("option", { name: "October 2026" })

    // When the user picks October as 300 ms are up, before the screen draws again
    // eslint-disable-next-line testing-library/no-unnecessary-act -- both steps must come before React draws again
    act(() => {
      vi.advanceTimersByTime(300)
      fireEvent.keyDown(october, { key: "Enter" })
    })

    // Then October's figures show over December's rows, with no placeholder
    expect(screen.getByRole("region", { name: "October 2026" })).toBeVisible()
    expect(screen.getByRole("cell", { name: "Rent" })).toBeVisible()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("gives each month picked its own 0.3 seconds before its rows say they are loading", async () => {
    // Given December's rows on screen, and November picked 200 ms ago, which never answers, nor does October
    server.use(neverAnswering("2026-11", "2026-10"))
    await openOnDecember()
    stopClock()
    pick("November 2026")
    act(() => vi.advanceTimersByTime(200))

    // When the user goes on to October, and 299 ms pass
    pick("October 2026")
    act(() => vi.advanceTimersByTime(299))

    // Then December's rows are still there, with no placeholder
    expect(screen.getByRole("cell", { name: "Rent" })).toBeVisible()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("says a month's rows are loading as soon as the user leaves an empty month, rather than showing it empty", async () => {
    // Given October 2026, which has no transactions, on screen, and a backend that never answers for November
    server.use(neverAnswering("2026-11"))
    await openOnDecember()
    pick("October 2026")
    await screen.findByText("No transactions this month")

    // When the user picks November
    stopClock()
    pick("November 2026")

    // Then the table says November's are loading, not that there are none
    expect(
      screen.queryByText("No transactions this month")
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("status", {
        name: "Loading November 2026's transactions",
      })
    ).toBeVisible()
  })

  it("says a month has no transactions, rather than listing nothing", async () => {
    // Given October 2026 has no transactions
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user chooses it
    await user.click(await screen.findByRole("combobox", { name: "Month" }))
    await user.click(screen.getByRole("option", { name: "October 2026" }))

    // Then its table says so
    const table = await screen.findByRole("table", {
      name: "October 2026's transactions",
    })
    expect(
      await within(table).findByText("No transactions this month")
    ).toBeVisible()
  })

  it("says the months couldn't load, and shows them once a retry succeeds", async () => {
    // Given the months fail once, then answer
    server.use(handleMoneyInOut(() => backendUnavailable(), { once: true }))
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user sees the error and retries
    const alert = await screen.findByRole("alert", {
      name: "Money in & out couldn't load",
    })
    await user.click(within(alert).getByRole("button", { name: "Retry" }))

    // Then December's figures show and the error is gone
    expect(
      await screen.findByRole("region", { name: "December 2026" })
    ).toBeVisible()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("says why the months couldn't load when the backend gave a reason", async () => {
    // Given the backend refuses the months, saying why
    server.use(
      handleMoneyInOut(() => problem(500, "The database is restarting"))
    )
    renderWithProviders(<MoneyInOutScreen />)

    // When the user sees the error
    const alert = await screen.findByRole("alert", {
      name: "Money in & out couldn't load",
    })

    // Then it gives the backend's reason
    expect(alert).toHaveTextContent("The database is restarting")
  })

  it("says why a month's transactions couldn't load when the backend gave a reason", async () => {
    // Given the backend refuses December's transactions, saying why
    server.use(
      handleMonthTransactions(() => problem(500, "The database is restarting"))
    )
    renderWithProviders(<MoneyInOutScreen />)

    // When the user sees the error
    const alert = await screen.findByRole("alert", {
      name: "December 2026's transactions couldn't load",
    })

    // Then it gives the backend's reason
    expect(alert).toHaveTextContent("The database is restarting")
  })

  it("says a month's transactions couldn't load, and lists them once a retry succeeds", async () => {
    // Given December's transactions fail once, then answer
    server.use(
      handleMonthTransactions(() => backendUnavailable(), { once: true })
    )
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)

    // When the user sees the error and retries
    const alert = await screen.findByRole("alert", {
      name: "December 2026's transactions couldn't load",
    })
    // An unread month is not an empty one
    expect(
      screen.queryByText("No transactions this month")
    ).not.toBeInTheDocument()
    await user.click(within(alert).getByRole("button", { name: "Retry" }))

    // Then the transactions are listed and the error is gone, the figures shown throughout
    expect(await screen.findByRole("cell", { name: "Rent" })).toBeVisible()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByRole("region", { name: "December 2026" })).toBeVisible()
  })

  it("says a month's rows are loading on a retry after they failed, rather than showing an earlier month's", async () => {
    // Given December's rows were on screen, then November's transactions fail, and don't answer again
    let failed = false
    server.use(
      handleMonthTransactions(({ request }) => {
        if (new URL(request.url).searchParams.get("month") !== "2026-11")
          return undefined
        if (failed) return new Promise<undefined>(() => {})
        failed = true
        return backendUnavailable()
      })
    )
    await openOnDecember()
    pick("November 2026")
    const alert = await screen.findByRole("alert", {
      name: "November 2026's transactions couldn't load",
    })

    // When the user retries
    stopClock()
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }))
    act(() => vi.advanceTimersByTime(1))

    // Then the table says November's are loading, and December's rows stay gone
    expect(screen.queryByRole("cell", { name: "Rent" })).not.toBeInTheDocument()
    expect(
      screen.getByRole("status", {
        name: "Loading November 2026's transactions",
      })
    ).toBeVisible()
  })

  it("says a month's rows are loading as soon as the user leaves a month that failed to load", async () => {
    // Given December's rows were on screen, then November's transactions fail, and a backend that never answers for October
    server.use(
      neverAnswering("2026-10"),
      handleMonthTransactions(({ request }) =>
        new URL(request.url).searchParams.get("month") === "2026-11"
          ? backendUnavailable()
          : undefined
      )
    )
    await openOnDecember()
    pick("November 2026")
    await screen.findByRole("alert", {
      name: "November 2026's transactions couldn't load",
    })

    // When the user picks October
    stopClock()
    pick("October 2026")

    // Then the table says October's are loading, with neither December's rows nor November's failure
    expect(
      screen.getByRole("status", {
        name: "Loading October 2026's transactions",
      })
    ).toBeVisible()
    expect(screen.queryByRole("cell", { name: "Rent" })).not.toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("keeps a month's rows on screen, under the error, when reading them again fails", async () => {
    // Given December's transactions listed, and a backend that fails to read them again
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    const table = await screen.findByRole("table", {
      name: "December 2026's transactions",
    })
    await within(table).findByRole("cell", { name: "Rent" })
    server.use(handleMonthTransactions(() => backendUnavailable()))

    // When an Import reads every screen's data again
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.upload(
      within(dialog).getByLabelText("CommBank CSV file"),
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(within(dialog).getByRole("button", { name: "Import" }))
    await within(dialog).findByRole("status", { name: "Imported" })
    await user.keyboard("{Escape}")

    // Then the error says so, and the rows behind December's figures stay listed below it
    expect(
      await screen.findByRole("alert", {
        name: "December 2026's transactions couldn't load",
      })
    ).toBeVisible()
    expect(within(table).getByRole("cell", { name: "Rent" })).toBeVisible()
  })

  it("shows one error when the months and the month's transactions both fail, and its retry reads both", async () => {
    // Given December listed, and a backend that fails to read the months and the month again
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    const table = await screen.findByRole("table", {
      name: "December 2026's transactions",
    })
    await within(table).findByRole("cell", { name: "Rent" })
    server.use(
      handleMoneyInOut(() => backendUnavailable(), { once: true }),
      handleMonthTransactions(() => backendUnavailable(), { once: true })
    )

    // When an Import reads every screen's data again
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.upload(
      within(dialog).getByLabelText("CommBank CSV file"),
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(within(dialog).getByRole("button", { name: "Import" }))
    await within(dialog).findByRole("status", { name: "Imported" })
    await user.keyboard("{Escape}")

    // Then the screen's error is the only one
    const alert = await screen.findByRole("alert", {
      name: "Money in & out couldn't load",
    })
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(1))

    // And its retry reads the month's transactions again too
    await user.click(within(alert).getByRole("button", { name: "Retry" }))
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    )
    expect(within(table).getByRole("cell", { name: "Rent" })).toBeVisible()
  })

  it("reads only the chosen month again on the screen's retry, leaving a month seen earlier as it was", async () => {
    // Given November seen, then December, and a backend that fails November from now on
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    await user.click(await screen.findByRole("combobox", { name: "Month" }))
    await user.click(screen.getByRole("option", { name: "November 2026" }))
    await screen.findByRole("cell", { name: "Fuel" })
    await user.click(screen.getByRole("combobox", { name: "Month" }))
    await user.click(screen.getByRole("option", { name: "December 2026" }))
    const table = await screen.findByRole("table", {
      name: "December 2026's transactions",
    })
    await within(table).findByRole("cell", { name: "Rent" })
    let november: "fails" | "never answers" = "fails"
    server.use(
      handleMonthTransactions(async ({ request }) => {
        if (new URL(request.url).searchParams.get("month") !== "2026-11")
          return undefined
        if (november === "fails") return backendUnavailable()
        await new Promise(() => {})
      }),
      handleMoneyInOut(() => backendUnavailable(), { once: true }),
      handleMonthTransactions(() => backendUnavailable(), { once: true })
    )

    // When an Import fails the months and December, and the user retries from the screen's error
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.upload(
      within(dialog).getByLabelText("CommBank CSV file"),
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(within(dialog).getByRole("button", { name: "Import" }))
    await within(dialog).findByRole("status", { name: "Imported" })
    await user.keyboard("{Escape}")
    const alert = await screen.findByRole("alert", {
      name: "Money in & out couldn't load",
    })
    await user.click(within(alert).getByRole("button", { name: "Retry" }))
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    )
    november = "never answers"

    // Then November, opened again, shows its rows with no error while it reads them again
    await user.click(screen.getByRole("combobox", { name: "Month" }))
    await user.click(screen.getByRole("option", { name: "November 2026" }))
    expect(await screen.findByRole("cell", { name: "Fuel" })).toBeVisible()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("shows an Import's transactions in the cards and the table without a reload", async () => {
    // Given a backend that adds three December rows to Everyday when a file is imported
    server.use(...moneyThatGrowsOnImport())
    const user = userEvent.setup()
    renderWithProviders(<MoneyInOutScreen />)
    const table = await screen.findByRole("table", {
      name: "December 2026's transactions",
    })
    await within(table).findByRole("cell", { name: "Rent" })

    // When the user imports a file into Everyday from the screen and closes the dialog
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.upload(
      within(dialog).getByLabelText("CommBank CSV file"),
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(within(dialog).getByRole("button", { name: "Import" }))
    await within(dialog).findByRole("status", { name: "Imported" })
    await user.keyboard("{Escape}")

    // Then December's Money out and the table include the new rows
    const figures = screen.getByRole("region", { name: "December 2026" })
    await waitFor(() =>
      expect(
        within(figures).getByRole("group", { name: "Money out" })
      ).toHaveTextContent("−589.95")
    )
    expect(
      within(table).getAllByRole("cell", { name: "Coffee Corner" })
    ).toHaveLength(2)
    expect(within(table).getAllByRole("row")).toHaveLength(8)
  })
})
