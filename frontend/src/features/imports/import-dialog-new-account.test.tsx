import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { onTestFinished } from "vitest"

import { HttpResponse } from "msw"

import {
  handleCreateAccount,
  handleListAccounts,
  handleListImports,
} from "@/api/generated/msw.gen"

import {
  accountsThatGrow,
  everyday,
} from "../../../test/mocks/handlers/accounts"
import { firstImport } from "../../../test/mocks/handlers/imports"
import { server } from "../../../test/mocks/node"
import { backendUnavailable } from "../../../test/mocks/responses"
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

  it("creates one Account when Create account is clicked twice back to back", async () => {
    // Given the dialog's New account fields, named Savings, on a backend whose Accounts grow
    server.use(...accountsThatGrow())
    window.history.pushState({}, "", "/imports")
    const user = userEvent.setup()
    renderWithProviders(<App />)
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

    // When the second click lands before React renders the first: a browser's double-click does,
    // and user-event re-renders between its clicks, so fireEvent stands in for it
    const create = within(dialog).getByRole("button", {
      name: "Create account",
    })
    fireEvent.click(create)
    fireEvent.click(create)

    // Then the sidebar lists Savings once
    const sidebar = screen.getByRole("navigation", {
      name: "Workspace",
      hidden: true,
    })
    expect(await within(sidebar).findAllByText("Savings")).toHaveLength(1)
  })

  it("asks for the new Account's details only once New account… is picked", async () => {
    // Given the dialog, open
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    expect(
      within(dialog).queryByRole("textbox", { name: "Name" })
    ).not.toBeInTheDocument()

    // When the user picks New account…
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // Then it asks for the new Account's name
    expect(within(dialog).getByRole("textbox", { name: "Name" })).toBeVisible()
  })

  it("offers Create account only once the new Account has a name, not just spaces", async () => {
    // Given the dialog with New account… picked
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )
    const name = within(dialog).getByRole("textbox", { name: "Name" })
    const create = within(dialog).getByRole("button", {
      name: "Create account",
    })

    // When the name is empty, then only spaces, then a name
    // Then Create account is unavailable until it's a name
    expect(create).toBeDisabled()
    await user.type(name, "   ")
    expect(create).toBeDisabled()
    await user.type(name, "Savings")
    expect(create).toBeEnabled()
  })

  it("creates the Account under its name without the spaces around it", async () => {
    // Given the dialog with New account… picked, on a backend whose Accounts grow
    server.use(...accountsThatGrow())
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // When the user names it "  Savings  " and creates it
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "  Savings  "
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )

    // Then the backend took it, and it is the chosen Account, named Savings exactly
    await waitFor(() =>
      expect(
        within(dialog).getByRole("combobox", { name: "Account" }).textContent
      ).toBe("Savings")
    )
  })

  it("leaves the Imports as they were when an Account is created", async () => {
    // Given the Imports couldn't load, on a backend whose Imports would load if read again
    let reads = 0
    server.use(
      ...accountsThatGrow(),
      handleListImports(() =>
        reads++ === 0 ? backendUnavailable() : HttpResponse.json([firstImport])
      )
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await screen.findByRole("alert", { name: "The Imports couldn't load" })

    // When the user creates the Account Savings in the dialog
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )
    await within(dialog).findByText("Savings", { selector: "span" })

    // Then the Imports weren't read again: they still say they couldn't load
    expect(
      screen.queryByRole("alert", {
        name: "The Imports couldn't load",
        hidden: true,
      })
    ).toBeInTheDocument()
  })

  it("says a failed Create account wasn't created, and creates it on retry", async () => {
    // Given a backend that fails the first create and takes the next
    let attempts = 0
    server.use(
      handleCreateAccount(
        () => (attempts++ === 0 ? backendUnavailable() : undefined) // on to the Accounts that grow
      ),
      ...accountsThatGrow()
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // When the user creates Savings
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )

    // Then the dialog says it wasn't created, and a retry creates it
    const banner = await within(dialog).findByRole("alert")
    expect(banner).toHaveAccessibleName("Savings wasn't created")
    await user.click(within(banner).getByRole("button", { name: "Retry" }))
    await waitFor(() =>
      expect(
        within(dialog).getByRole("combobox", { name: "Account" })
      ).toHaveTextContent("Savings")
    )
  })

  it("chooses the created Account even when the Accounts then fail to load again", async () => {
    // Given the Accounts load once, a create succeeds, and every later load fails
    let loads = 0
    server.use(
      handleListAccounts(() =>
        loads++ === 0 ? HttpResponse.json([everyday]) : backendUnavailable()
      )
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // When the user creates Savings
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )

    // Then the Account select holds Savings
    await waitFor(() =>
      expect(
        within(dialog).getByRole("combobox", { name: "Account" })
      ).toHaveTextContent("Savings")
    )
  })

  it("shows only the latest failure's banner when Create account fails while the Accounts can't load", async () => {
    // Given the Accounts won't load, and neither will a create
    server.use(
      handleListAccounts(() => backendUnavailable()),
      handleCreateAccount(() => backendUnavailable())
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await within(dialog).findByRole("alert", {
      name: "The Accounts couldn't load",
    })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // When the user creates Savings
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )

    // Then the dialog's one banner says Savings wasn't created
    await within(dialog).findByRole("alert", { name: "Savings wasn't created" })
    expect(within(dialog).getAllByRole("alert")).toHaveLength(1)
  })

  it("shows the failed Create account over the Accounts when both fail in the same millisecond", async () => {
    // Given a clock that stands still, the Accounts won't load, and neither will a create
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 11, 16))
    onTestFinished(() => now.mockRestore())
    server.use(
      handleListAccounts(() => backendUnavailable()),
      handleCreateAccount(() => backendUnavailable())
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await within(dialog).findByRole("alert", {
      name: "The Accounts couldn't load",
    })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // When the user creates Savings
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )

    // Then the one banner is the user's own last action's
    await within(dialog).findByRole("alert", { name: "Savings wasn't created" })
    expect(within(dialog).getAllByRole("alert")).toHaveLength(1)
  })

  it("says why a failed Create account wasn't created when the backend gives a reason", async () => {
    // Given a backend that refuses the create, saying why
    server.use(
      handleCreateAccount(() =>
        HttpResponse.json(
          { status: 400, detail: "An Account needs a name" },
          { status: 400 }
        )
      )
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // When the user creates Savings
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )

    // Then the banner gives the backend's reason, not that it didn't answer
    const banner = await within(dialog).findByRole("alert", {
      name: "Savings wasn't created",
    })
    expect(banner).toHaveTextContent("An Account needs a name")
    expect(banner).not.toHaveTextContent("didn't answer")
  })

  it("lists no Accounts in the sidebar the backend never sent when one is created while they never loaded", async () => {
    // Given the app, with Accounts that fail to load, and whose next read the backend is slow to answer
    let slow = false
    server.use(
      handleListAccounts(async () => {
        if (slow) await new Promise(() => {})
        return backendUnavailable()
      })
    )
    window.history.pushState({}, "", "/imports")
    const user = userEvent.setup()
    renderWithProviders(<App />)
    const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
    await user.click(await screen.findByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await within(dialog).findByRole("alert", {
      name: "The Accounts couldn't load",
    })

    // When the user creates Savings while the Accounts are read again
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    slow = true
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )
    await waitFor(() =>
      expect(
        within(dialog).getByRole("combobox", { name: "Account" })
      ).toHaveTextContent("Savings")
    )

    // Then the sidebar doesn't list Savings as if it were the user's only Account
    expect(within(sidebar).queryByText("Savings")).not.toBeInTheDocument()
  })

  it("lists just the created Account when the Accounts never loaded", async () => {
    // Given the Accounts never load, and a create succeeds
    server.use(handleListAccounts(() => backendUnavailable()))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )

    // When the user creates Savings and opens the Account select again
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )
    await waitFor(() =>
      expect(
        within(dialog).getByRole("combobox", { name: "Account" })
      ).toHaveTextContent("Savings")
    )
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))

    // Then its options are Savings and New account…, nothing else
    expect(
      (await screen.findAllByRole("option")).map((option) => option.textContent)
    ).toEqual(["Savings", "New account…"])
  })

  it("keeps offering every Account it created while the Accounts never loaded", async () => {
    // Given the Accounts never load, and each create succeeds with the next id
    server.use(
      handleListAccounts(() => backendUnavailable()),
      ...accountsThatGrow()
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    const accountSelect = within(dialog).getByRole("combobox", {
      name: "Account",
    })

    // When the user creates Savings, then Bills
    for (const name of ["Savings", "Bills"]) {
      await user.click(accountSelect)
      await user.click(
        await screen.findByRole("option", { name: "New account…" })
      )
      await user.type(
        within(dialog).getByRole("textbox", { name: "Name" }),
        name
      )
      await user.click(
        within(dialog).getByRole("button", { name: "Create account" })
      )
      await waitFor(() => expect(accountSelect).toHaveTextContent(name))
    }
    await user.click(accountSelect)

    // Then both are offered, in the order they were created, before New account…
    expect(
      (await screen.findAllByRole("option")).map((option) => option.textContent)
    ).toEqual(["Savings", "Bills", "New account…"])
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

  it("keeps the Account the user picked while Create account was on its way", async () => {
    // Given a backend that holds the create until the test lets it through
    let letThrough = () => {}
    const held = new Promise<void>((resolve) => (letThrough = resolve))
    server.use(...accountsThatGrow())
    server.use(
      handleCreateAccount(async () => {
        await held
      })
    )
    window.history.pushState({}, "", "/imports")
    const user = userEvent.setup()
    renderWithProviders(<App />)

    // When the user creates Savings, then picks Everyday before the create comes back
    await user.click(await screen.findByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    const select = within(dialog).getByRole("combobox", { name: "Account" })
    await user.click(select)
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )
    await user.click(select)
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    letThrough()

    // Then once Savings is created and listed, the dialog still has Everyday chosen
    const sidebar = screen.getByRole("navigation", {
      name: "Workspace",
      hidden: true,
    })
    expect(await within(sidebar).findByText("Savings")).toBeInTheDocument()
    expect(select).toHaveTextContent("Everyday")
  })

  it("keeps a second new Account's name when the user went back to New account… while the first create was on its way", async () => {
    // Given a backend that holds the create until the test lets it through
    let letThrough = () => {}
    const held = new Promise<void>((resolve) => (letThrough = resolve))
    server.use(...accountsThatGrow())
    server.use(
      handleCreateAccount(async () => {
        await held
      })
    )
    window.history.pushState({}, "", "/imports")
    const user = userEvent.setup()
    renderWithProviders(<App />)

    // When the user creates Savings, picks Everyday, then New account… again and types Holiday
    await user.click(await screen.findByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    const select = within(dialog).getByRole("combobox", { name: "Account" })
    await user.click(select)
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Savings"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Create account" })
    )
    await user.click(select)
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(select)
    await user.click(
      await screen.findByRole("option", { name: "New account…" })
    )
    await user.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Holiday"
    )
    letThrough()

    // Then once Savings is created and listed, the dialog still holds the Holiday the user typed
    const sidebar = screen.getByRole("navigation", {
      name: "Workspace",
      hidden: true,
    })
    expect(await within(sidebar).findByText("Savings")).toBeInTheDocument()
    expect(select).toHaveTextContent("New account…")
    expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveValue(
      "Holiday"
    )
  })
})
