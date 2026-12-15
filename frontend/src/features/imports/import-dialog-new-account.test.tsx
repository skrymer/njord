import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { accountsThatGrow } from "../../../test/mocks/handlers/accounts"
import { server } from "../../../test/mocks/node"
import { renderWithProviders } from "../../../test/render"
import App from "../../App"
import { ImportsScreen } from "./imports-screen"

describe("the import dialog's New account", () => {
  it("creates a CommBank Account, which then shows in the dialog's Account list and the sidebar", async () => {
    // Given the Imports screen, with the user's one Account, Everyday
    server.use(...accountsThatGrow())
    window.history.pushState({}, "", "/imports")
    const user = userEvent.setup()
    renderWithProviders(<App />)

    // When the user opens the dialog, picks New account…, names it Savings and creates it
    await user.click(await screen.findByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    expect(
      within(dialog).getByRole("combobox", { name: "Institution" })
    ).toHaveTextContent("CommBank")
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )

    // Then Savings is the dialog's chosen Account, and the sidebar lists it under Everyday
    expect(
      await within(dialog).findByRole("combobox", { name: "Account" })
    ).toHaveTextContent("Savings")
    const sidebar = screen.getByRole("navigation", {
      name: "Workspace",
      hidden: true,
    })
    expect(await within(sidebar).findByText("Savings")).toBeInTheDocument()
    expect(within(sidebar).getByText("Everyday")).toBeInTheDocument()
  })

  it("keeps Import unavailable until the new Account is created", async () => {
    // Given the dialog with a file picked
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.upload(
      within(dialog).getByLabelText("CommBank CSV file"),
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // When the user picks New account… but hasn't created it yet
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // Then there is no Account to import into, so Import is disabled
    expect(
      within(dialog).getByRole("button", { name: "Import" })
    ).toBeDisabled()
  })
})
