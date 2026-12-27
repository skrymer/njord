import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { handleListImports } from "@/api/generated/msw.gen"
import {
  firstImport,
  flaggedImport,
  mismatchReason,
  otherBankReason,
  refusedImport,
  undoneImport,
} from "../../../test/mocks/handlers/imports"
import { server } from "../../../test/mocks/node"
import { backendUnavailable } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { cellIn } from "../../../test/table"
import { ImportsScreen } from "./imports-screen"

describe("the Imports screen", () => {
  it("lists each Import with its time, file, Account, rows added, rows skipped and status", async () => {
    // Given the user's one earlier Import: everyday-december.csv into Everyday, 42 rows added and 7
    // skipped, at 09:30 UTC on 10 Dec 2026, which is 20:30 in Sydney, where the suite runs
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
    ).toEqual(["When", "File", "Account", "Added", "Skipped", "Status"])
    expect(
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent)
    ).toEqual([
      "10 Dec 2026, 20:30",
      "everyday-december.csv",
      "Everyday",
      "42",
      "7",
      "Imported",
    ])
  })

  it("shows a Refused import as Refused, with nothing added", async () => {
    // Given an earlier Import the backend refused
    server.use(handleListImports({ body: [refusedImport] }))

    // When the screen opens
    renderWithProviders(<ImportsScreen />)

    // Then its row says Refused, with 0 added
    const row = await screen.findByRole("row", { name: /other-bank\.csv/ })
    expect(cellIn(row, "Added")).toHaveTextContent(/^0$/)
    expect(cellIn(row, "Status")).toHaveTextContent(/^Refused$/)
  })

  it("marks a Refused import's row as having its reason in the details, and an imported one not", async () => {
    // Given an Import the backend refused, and one it imported
    server.use(handleListImports({ body: [refusedImport, firstImport] }))

    // When the screen opens
    renderWithProviders(<ImportsScreen />)

    // Then only the refused row carries the mark
    const refused = await screen.findByRole("row", { name: /other-bank\.csv/ })
    const imported = screen.getByRole("row", { name: /everyday-december\.csv/ })
    const mark = { name: "Its reason is in the details" }
    expect(within(refused).getByRole("img", mark)).toBeInTheDocument()
    expect(within(imported).queryByRole("img", mark)).not.toBeInTheDocument()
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

  it("shows a Flagged import as Flagged with the rows it added, its reason a click away in its details", async () => {
    // Given an earlier Import the backend flagged, which added 5 rows
    server.use(handleListImports({ body: [flaggedImport] }))
    const user = userEvent.setup()

    // When the screen opens
    renderWithProviders(<ImportsScreen />)

    // Then its row says Flagged, with 5 added, and is marked as having its reason in the details
    const row = await screen.findByRole("row", { name: /saver-december\.csv/ })
    expect(cellIn(row, "Status")).toHaveTextContent(/^Flagged$/)
    expect(cellIn(row, "Added")).toHaveTextContent(/^5$/)
    expect(
      within(row).getByRole("img", { name: "Its reason is in the details" })
    ).toBeInTheDocument()

    // And once the user opens it, the details give the reason
    await user.click(
      within(row).getByRole("button", { name: "saver-december.csv" })
    )
    expect(
      await screen.findByRole("dialog", { name: "saver-december.csv" })
    ).toHaveTextContent(mismatchReason)
  })

  it("shows an undone Import as Undone, its row without the mark, and the reason it was flagged for in its details", async () => {
    // Given an Import the backend flagged, which the user has undone
    server.use(handleListImports({ body: [undoneImport] }))
    const user = userEvent.setup()

    // When the screen opens
    renderWithProviders(<ImportsScreen />)

    // Then its row says Undone, and isn't marked as having a reason
    const row = await screen.findByRole("row", { name: /undone-december\.csv/ })
    expect(cellIn(row, "Status")).toHaveTextContent(/^Undone$/)
    expect(within(row).queryByRole("img")).not.toBeInTheDocument()

    // And once the user opens it, the details say Undone too, and still give the reason
    await user.click(
      within(row).getByRole("button", { name: "undone-december.csv" })
    )
    const details = await screen.findByRole("dialog", {
      name: "undone-december.csv",
    })
    expect(within(details).getByText("Undone")).toBeVisible()
    expect(details).toHaveTextContent(mismatchReason)
  })

  it("shows an undone Import's badge as an outline, as the design has it", async () => {
    // Given an Import the user undid
    server.use(handleListImports({ body: [undoneImport] }))

    // When the screen renders
    renderWithProviders(<ImportsScreen />)

    // Then its badge is the outline one
    expect(await screen.findByText("Undone")).toHaveAttribute(
      "data-variant",
      "outline"
    )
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

  it("shows no table when the Imports have never loaded, which would look like having none", async () => {
    // Given the Imports API fails
    server.use(handleListImports(() => backendUnavailable()))

    // When the screen renders
    renderWithProviders(<ImportsScreen />)

    // Then it says the Imports couldn't load, with no table
    await screen.findByRole("alert", { name: "The Imports couldn't load" })
    expect(
      screen.queryByRole("table", { name: "Imports" })
    ).not.toBeInTheDocument()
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
