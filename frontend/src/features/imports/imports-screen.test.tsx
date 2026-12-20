import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { handleListImports } from "@/api/generated/msw.gen"
import {
  firstImport,
  otherBankReason,
  refusedImport,
} from "../../../test/mocks/handlers/imports"
import { server } from "../../../test/mocks/node"
import { backendUnavailable } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { ImportsScreen } from "./imports-screen"

describe("the Imports screen", () => {
  it("lists each Import with its time, file, Account, rows added and status", async () => {
    // Given the user's one earlier Import: everyday-december.csv into Everyday, 42 rows, at
    // 09:30 UTC on 10 Dec 2026, which is 20:30 in Sydney, where the suite runs
    // When the screen opens
    renderWithProviders(<ImportsScreen />)

    // Then its row shows each of them under the table's columns
    const table = await screen.findByRole("table", { name: "Imports" })
    await within(table).findByRole("cell", { name: "everyday-december.csv" })
    const [header, row] = within(table).getAllByRole("row")
    expect(
      within(header)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent)
    ).toEqual(["When", "File", "Account", "Added", "Status"])
    expect(
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent)
    ).toEqual([
      "10 Dec 2026, 20:30",
      "everyday-december.csv",
      "Everyday",
      "42",
      "Imported",
    ])
  })

  it("shows a Refused import as Refused, with nothing added", async () => {
    // Given an earlier Import the backend refused
    server.use(handleListImports({ body: [refusedImport] }))

    // When the screen opens
    renderWithProviders(<ImportsScreen />)

    // Then its row says Refused, with 0 added
    await screen.findByRole("cell", { name: "other-bank.csv" })
    expect(cellUnder("other-bank.csv", "Added")).toHaveTextContent(/^0$/)
    expect(cellUnder("other-bank.csv", "Status")).toHaveTextContent(/^Refused$/)
  })

  /** The cell of [fileName]'s row in the [column] column, found by its header, not its position. */
  function cellUnder(fileName: string, column: string) {
    const headers = screen.getAllByRole("columnheader")
    const index = headers.findIndex((header) => header.textContent === column)
    const row = screen.getByRole("row", { name: new RegExp(fileName) })
    return within(row).getAllByRole("cell")[index]
  }

  it("marks a Refused import's row as having its reason in the details, and an imported one not", async () => {
    // Given an Import the backend refused, and one it imported
    server.use(handleListImports({ body: [refusedImport, firstImport] }))

    // When the screen opens
    renderWithProviders(<ImportsScreen />)

    // Then only the refused row carries the mark
    const rowOf = async (fileName: string) =>
      (await screen.findByRole("cell", { name: fileName })).closest("tr")!
    const mark = { name: "Its reason is in the details" }
    expect(
      within(await rowOf("other-bank.csv")).getByRole("img", mark)
    ).toBeInTheDocument()
    expect(
      within(await rowOf("everyday-december.csv")).queryByRole("img", mark)
    ).not.toBeInTheDocument()
  })

  it("opens a Refused import's details from its row, saying why it was refused", async () => {
    // Given an earlier Import the backend refused
    server.use(handleListImports({ body: [refusedImport] }))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user opens its row
    await user.click(
      await screen.findByRole("button", { name: "other-bank.csv" })
    )

    // Then its details name the file and give the backend's reason
    const details = await screen.findByRole("dialog", {
      name: "other-bank.csv",
    })
    expect(details).toHaveTextContent(otherBankReason)
  })

  it("opens an imported Import's details with no reason in them", async () => {
    // Given an earlier Import the backend imported
    server.use(handleListImports({ body: [firstImport] }))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user opens its row
    await user.click(
      await screen.findByRole("button", { name: "everyday-december.csv" })
    )

    // Then its details name the file and hold no reason
    const details = await screen.findByRole("dialog", {
      name: "everyday-december.csv",
    })
    expect(within(details).queryByRole("paragraph")).not.toBeInTheDocument()
  })

  it("says the Imports couldn't load, and shows them once a retry succeeds", async () => {
    // Given the Imports API fails once, then answers
    server.use(handleListImports(() => backendUnavailable(), { once: true }))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user sees the error and retries
    const alert = await screen.findByRole("alert", {
      name: "The Imports couldn't load",
    })
    await user.click(within(alert).getByRole("button", { name: "Retry" }))

    // Then the Imports are listed and the error is gone
    expect(
      await screen.findByRole("cell", { name: "everyday-december.csv" })
    ).toBeVisible()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
