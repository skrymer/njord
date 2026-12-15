import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { importsThatGrow } from "../../../test/mocks/handlers/imports"
import { server } from "../../../test/mocks/node"
import { renderWithProviders } from "../../../test/render"
import { ImportsScreen } from "./imports-screen"

describe("the import dialog", () => {
  it("imports a CommBank file into the chosen Account and says how many rows it added", async () => {
    // Given the Imports screen, and a CommBank file the backend will add 3 rows from
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const file = new File(
      ['"Transaction Date","Description","Amount","Balance"\n'],
      "statement.csv",
      {
        type: "text/csv",
      }
    )

    // When the user opens the dialog, picks the file and the Everyday Account, and imports
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.upload(within(dialog).getByLabelText("CommBank CSV file"), file)
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(within(dialog).getByRole("button", { name: "Import" }))

    // Then the dialog says the file was imported, and how many rows it added
    expect(
      await within(dialog).findByRole("status", { name: "Imported" })
    ).toHaveTextContent("statement.csv: 3 rows added to Everyday")
  })

  it("lists the new Import first on the Imports screen once the dialog closes", async () => {
    // Given the Imports screen, with the user's one earlier Import
    server.use(...importsThatGrow())
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const file = new File(["x"], "statement.csv", { type: "text/csv" })

    // When the user imports a file into Everyday and closes the dialog
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.upload(within(dialog).getByLabelText("CommBank CSV file"), file)
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(within(dialog).getByRole("button", { name: "Import" }))
    await within(dialog).findByRole("status", { name: "Imported" })
    await user.keyboard("{Escape}")

    // Then the Imports list it first, above the earlier one
    const table = screen.getByRole("table", { name: "Imports" })
    await waitFor(() =>
      expect(
        within(table)
          .getAllByRole("row")
          .slice(1)
          .map((row) => within(row).getAllByRole("cell")[1].textContent)
      ).toEqual(["statement.csv", "everyday-december.csv"])
    )
  })
})
