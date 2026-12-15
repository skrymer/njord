import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { accountsThatGrow } from "../../../test/mocks/handlers/accounts"
import { server } from "../../../test/mocks/node"
import { renderWithProviders } from "../../../test/render"
import App from "../../App"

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
})
