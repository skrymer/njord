import "../../../test/node-uploads"

import { screen, waitFor, within } from "@testing-library/react"
import userEvent, { type UserEvent } from "@testing-library/user-event"

import { HttpResponse } from "msw"

import { handleImportFile, handleListAccounts } from "@/api/generated/msw.gen"

import { everyday } from "../../../test/mocks/handlers/accounts"
import { importsThatGrow } from "../../../test/mocks/handlers/imports"
import { server } from "../../../test/mocks/node"
import { renderWithProviders } from "../../../test/render"
import App from "../../App"
import { ImportsScreen } from "./imports-screen"

/** Opens the dialog, picks the file and the Everyday Account, and imports; returns the dialog. */
async function importIntoEveryday(user: UserEvent, file: File) {
  await user.click(screen.getByRole("button", { name: "Import CSV" }))
  const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
  await user.upload(within(dialog).getByLabelText("CommBank CSV file"), file)
  await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
  await user.click(await screen.findByRole("option", { name: "Everyday" }))
  await user.click(within(dialog).getByRole("button", { name: "Import" }))
  return dialog
}

describe("the import dialog", () => {
  it("imports a CommBank file into the chosen Account and says how many rows it added", async () => {
    // Given the Imports screen, and a CommBank file the backend will add 3 rows from
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const file = new File(
      ['"Transaction Date","Description","Amount","Balance"\n'],
      "statement.csv",
      { type: "text/csv" }
    )

    // When the user imports it into Everyday
    const dialog = await importIntoEveryday(user, file)

    // Then the dialog says the file was imported, and how many rows it added
    expect(
      await within(dialog).findByRole("status", { name: "Imported" })
    ).toHaveTextContent("statement.csv: 3 rows added to Everyday")
  })

  it("asks for an Account until one is chosen", async () => {
    // Given the Imports screen
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user opens the dialog
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })

    // Then the Account select asks for one
    expect(
      within(dialog).getByRole("combobox", { name: "Account" })
    ).toHaveTextContent("Choose an Account")
  })

  it("offers only New account… while the Accounts can't load", async () => {
    // Given the Accounts won't load
    server.use(
      handleListAccounts(() =>
        HttpResponse.json({ message: "unavailable" }, { status: 503 })
      )
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user opens the dialog's Account select
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))

    // Then New account… is its one option
    expect(
      (await screen.findAllByRole("option")).map((option) => option.textContent)
    ).toEqual(["New account…"])
  })

  it("leaves the Accounts as they were once a file is imported", async () => {
    // Given the app on the Imports screen, and a backend whose Accounts hold Savings too once a
    // file is imported
    let imported = false
    server.use(
      handleImportFile(() => {
        imported = true
        return undefined // on to the Imports that grow
      }),
      ...importsThatGrow(),
      handleListAccounts(() =>
        HttpResponse.json(
          imported
            ? [everyday, { id: 2, name: "Savings", institution: "COMMBANK" }]
            : [everyday]
        )
      )
    )
    window.history.pushState({}, "", "/imports")
    const user = userEvent.setup()
    renderWithProviders(<App />)
    const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
    await within(sidebar).findByText("Everyday")

    // When the user imports a file into Everyday, and the Imports list it
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await within(dialog).findByRole("status", { name: "Imported" })
    await user.keyboard("{Escape}")
    await screen.findByRole("cell", { name: "statement.csv" })

    // Then the sidebar's Accounts weren't read again
    expect(within(sidebar).queryByText("Savings")).not.toBeInTheDocument()
  })

  it("lists the new Import first on the Imports screen once the dialog closes", async () => {
    // Given the Imports screen, with the user's one earlier Import
    server.use(...importsThatGrow())
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const file = new File(["x"], "statement.csv", { type: "text/csv" })

    // When the user imports a file into Everyday and closes the dialog
    const dialog = await importIntoEveryday(user, file)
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
