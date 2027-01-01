import "../../../test/node-uploads"

import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent, { type UserEvent } from "@testing-library/user-event"

import { HttpResponse } from "msw"

import {
  handleCreateAccount,
  handleImportFile,
  handleListAccounts,
} from "@/api/generated/msw.gen"

import { everyday } from "../../../test/mocks/handlers/accounts"
import {
  firstImport,
  importsThatFlag,
  importsThatGrow,
  importsThatRefuse,
  mismatchReason,
  otherBankReason,
} from "../../../test/mocks/handlers/imports"
import { server } from "../../../test/mocks/node"
import {
  backendUnavailable,
  gatewayFailure,
  problem,
} from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { cellIn } from "../../../test/table"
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

    // Then the dialog says the file was imported, and how many rows it added and skipped
    expect(
      await within(dialog).findByRole("status", { name: "Imported" })
    ).toHaveTextContent(
      "statement.csv: 3 rows added to Everyday, 2 skipped as already imported"
    )
  })

  it("says a refused file was refused, why, and that nothing was added", async () => {
    // Given a backend that refuses every file as another bank's export
    server.use(...importsThatRefuse())
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports one into Everyday
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "other-bank.csv", { type: "text/csv" })
    )

    // Then the dialog says it was refused, with the reason, and that nothing was added
    const outcome = await within(dialog).findByRole("status", {
      name: "Refused",
    })
    expect(outcome).toHaveTextContent(otherBankReason)
    expect(outcome).toHaveTextContent("Nothing was added to Everyday")
    expect(
      within(dialog).queryByRole("status", { name: "Imported" })
    ).not.toBeInTheDocument()
  })

  it("says a flagged file was flagged, why, and how many rows it still added", async () => {
    // Given a backend that flags every file, as one of another Account
    server.use(...importsThatFlag())
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports one into Everyday
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "saver.csv", { type: "text/csv" })
    )

    // Then the dialog says it was flagged, not Imported, with the reason and the rows added
    const outcome = await within(dialog).findByRole("status")
    expect(within(outcome).queryByText("Imported")).not.toBeInTheDocument()
    expect(within(outcome).getByText("Flagged")).toBeVisible()
    expect(outcome).toHaveTextContent(mismatchReason)
    expect(outcome).toHaveTextContent(
      "saver.csv: 3 rows added to Everyday, 2 skipped as already imported"
    )
  })

  it("goes back to the form from a refusal on Choose another file, keeping the Account and clearing the file", async () => {
    // Given a file refused on its way into Everyday
    server.use(...importsThatRefuse())
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "other-bank.csv", { type: "text/csv" })
    )
    await within(dialog).findByRole("status", { name: "Refused" })

    // When the user chooses another file
    await user.click(
      within(dialog).getByRole("button", { name: "Choose another file" })
    )

    // Then the refusal gives way to the form, Everyday still chosen, no file picked, so Import waits
    expect(
      within(dialog).queryByRole("status", { name: "Refused" })
    ).not.toBeInTheDocument()
    expect(
      within(dialog).getByRole("combobox", { name: "Account" })
    ).toHaveTextContent("Everyday")
    expect(
      within(dialog).getByLabelText<HTMLInputElement>("CommBank CSV file").files
    ).toHaveLength(0)
    expect(
      within(dialog).getByRole("button", { name: "Import" })
    ).toBeDisabled()
  })

  it("asks for an Account again once the form is reset", async () => {
    // Given the form with Everyday chosen
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
    const account = within(dialog).getByRole("combobox", { name: "Account" })
    await user.click(account)
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    expect(account).toHaveTextContent("Everyday")

    // When the form is reset, on which the select goes back to naming no Account
    fireEvent.reset(account)

    // Then it asks for one again, rather than showing a blank
    expect(account).toHaveTextContent("Choose an Account")
  })

  it("offers Close beside a refusal, and no Retry, since the same file is refused again", async () => {
    // Given a file refused on its way into Everyday
    server.use(...importsThatRefuse())
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "other-bank.csv", { type: "text/csv" })
    )
    const outcome = await within(dialog).findByRole("status", {
      name: "Refused",
    })
    expect(
      within(dialog).queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument()

    // When the user closes it from the outcome's own Close, beside Choose another file
    await user.click(within(outcome).getByRole("button", { name: "Close" }))

    // Then the dialog is gone
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Import CSV" })
      ).not.toBeInTheDocument()
    )
  })

  it("keeps its form's submit to itself, so the browser never reloads the page", async () => {
    // Given the dialog, open
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })

    // When its form is submitted
    const form = within(dialog).getByRole<HTMLButtonElement>("button", {
      name: "Import",
    }).form!
    const browserSubmits = fireEvent.submit(form)

    // Then the browser was told not to submit it
    expect(browserSubmits).toBe(false)
  })

  it("says 1 row, not 1 rows, when the backend adds one", async () => {
    // Given a backend that adds one row from the file and skips none
    server.use(
      handleImportFile(() =>
        HttpResponse.json(
          {
            ...firstImport,
            id: 2,
            fileName: "statement.csv",
            added: 1,
            skipped: 0,
          },
          { status: 201 }
        )
      )
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports it into Everyday
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // Then the dialog says one row was added, and none skipped
    expect(
      await within(dialog).findByRole("status", { name: "Imported" })
    ).toHaveTextContent(
      "statement.csv: 1 row added to Everyday, 0 skipped as already imported"
    )
  })

  it("shows the later failure's banner when an import fails after a Create account failed", async () => {
    // Given a backend that fails every create and every import
    server.use(
      handleCreateAccount(() => backendUnavailable()),
      handleImportFile(() => backendUnavailable())
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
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
    await within(dialog).findByRole("alert", { name: "Savings wasn't created" })

    // When the user then imports a file into Everyday
    await user.upload(
      within(dialog).getByLabelText("CommBank CSV file"),
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    await user.click(await screen.findByRole("option", { name: "Everyday" }))
    await user.click(within(dialog).getByRole("button", { name: "Import" }))

    // Then the dialog's one banner is the import's
    await within(dialog).findByRole("alert", {
      name: "statement.csv wasn't imported",
    })
    expect(within(dialog).getAllByRole("alert")).toHaveLength(1)
  })

  it("shows a failed import's banner when the Accounts failed while it was still on its way", async () => {
    // Given an import the backend answers only once let go, and Accounts that fail once told to
    let letImportGo: () => void = () => {}
    const importLetGo = new Promise<void>((resolve) => (letImportGo = resolve))
    let accountsFail = false
    server.use(
      handleImportFile(async () => {
        await importLetGo
        return backendUnavailable()
      }),
      handleListAccounts(() =>
        accountsFail ? backendUnavailable() : undefined
      )
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // When the Accounts fail to load again while the import is on its way, and the import then fails
    accountsFail = true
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
    await within(dialog).findByRole("alert", {
      name: "The Accounts couldn't load",
    })
    letImportGo()

    // Then the dialog's one banner is the import's, which failed last
    await within(dialog).findByRole("alert", {
      name: "statement.csv wasn't imported",
    })
    expect(within(dialog).getAllByRole("alert")).toHaveLength(1)
  })

  it("says a failed import wasn't imported, keeps the form, and imports on retry", async () => {
    // Given a backend that fails the first import and takes the next
    let attempts = 0
    server.use(
      handleImportFile(() =>
        attempts++ === 0 ? backendUnavailable() : undefined
      )
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports a file into Everyday
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // Then the dialog says it wasn't imported, above the form it keeps
    const banner = await within(dialog).findByRole("alert")
    expect(banner).toHaveAccessibleName("statement.csv wasn't imported")
    expect(banner).toHaveTextContent("njord's backend didn't answer")
    expect(within(dialog).getByLabelText("CommBank CSV file")).toBeVisible()

    // And a retry imports it
    await user.click(within(banner).getByRole("button", { name: "Retry" }))
    expect(
      await within(dialog).findByRole("status", { name: "Imported" })
    ).toHaveTextContent("statement.csv: 3 rows added to Everyday")
  })

  it("says why a failed import wasn't imported when the backend gives a reason", async () => {
    // Given a listed Everyday the backend no longer knows, as after it went elsewhere
    server.use(handleListAccounts({ body: [{ ...everyday, id: 7 }] }))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports a file into it
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // Then the banner gives the backend's reason
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "No Account 7"
    )
  })

  it("offers no Retry for a file over the size limit, since the same file is refused again", async () => {
    // Given a backend that refuses the file for its size
    const limit = "The file is larger than the 10 MB an Import takes"
    server.use(handleImportFile(() => problem(413, limit)))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports the file
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // Then the banner gives the limit, and offers no Retry
    const banner = await within(dialog).findByRole("alert")
    expect(banner).toHaveTextContent(limit)
    expect(
      within(banner).queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument()
  })

  it("offers Retry for a refusal that isn't the size limit, which may succeed once sent again", async () => {
    // Given a backend that fails the import with a problem of its own
    server.use(
      handleImportFile(() => problem(500, "The database is restarting"))
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports the file
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // Then the banner gives the reason, and offers Retry
    const banner = await within(dialog).findByRole("alert")
    expect(banner).toHaveTextContent("The database is restarting")
    expect(
      within(banner).getByRole("button", { name: "Retry" })
    ).toBeInTheDocument()
  })

  it("offers Retry when an import fails with a reply that isn't JSON", async () => {
    // Given a gateway that answers the import in plain text
    server.use(handleImportFile(() => gatewayFailure()))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports the file
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // Then the banner, rather than a crashed screen, says the backend didn't answer, and offers Retry
    const banner = await within(dialog).findByRole("alert")
    expect(banner).toBeInTheDocument()
    expect(banner).toHaveTextContent("njord's backend didn't answer")
    expect(
      within(banner).getByRole("button", { name: "Retry" })
    ).toBeInTheDocument()
  })

  it("keeps naming the file that failed once the file field is cleared", async () => {
    // Given an import of statement.csv that failed
    server.use(handleImportFile(() => backendUnavailable()))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await within(dialog).findByRole("alert")

    // When the user clears the file field
    await user.upload(within(dialog).getByLabelText("CommBank CSV file"), [])

    // Then the banner still says statement.csv wasn't imported
    expect(within(dialog).getByRole("alert")).toHaveAccessibleName(
      "statement.csv wasn't imported"
    )
  })

  it("imports the file once for one Retry", async () => {
    // Given a backend whose Imports grow, which fails the first import and takes the next
    let attempts = 0
    server.use(
      handleImportFile(() =>
        attempts++ === 0 ? backendUnavailable() : undefined
      ),
      ...importsThatGrow()
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "retried.csv", { type: "text/csv" })
    )

    // When the import fails and the user clicks Retry once
    const banner = await within(dialog).findByRole("alert")
    await user.click(within(banner).getByRole("button", { name: "Retry" }))
    await within(dialog).findByRole("status", { name: "Imported" })

    // Then the Imports list holds the file once
    await user.keyboard("{Escape}")
    expect(await screen.findAllByText("retried.csv")).toHaveLength(1)
  })

  it("says the Accounts couldn't load, and lists them once a retry succeeds", async () => {
    // Given a backend whose Accounts fail to load until it recovers
    let recovered = false
    server.use(
      handleListAccounts(() => (recovered ? undefined : backendUnavailable()))
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user opens the dialog
    await user.click(screen.getByRole("button", { name: "Import CSV" }))
    const dialog = await screen.findByRole("dialog", { name: "Import CSV" })

    // Then it says the Accounts couldn't load, and once the backend recovers a retry lists them
    const banner = await within(dialog).findByRole("alert")
    expect(banner).toHaveAccessibleName("The Accounts couldn't load")
    recovered = true
    await user.click(within(banner).getByRole("button", { name: "Retry" }))
    await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
    expect(
      await screen.findByRole("option", { name: "Everyday" })
    ).toBeVisible()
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
    server.use(handleListAccounts(() => backendUnavailable()))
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

  it("reads everything again once a file is imported, the Accounts included", async () => {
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

    // Then the sidebar's Accounts were read again too
    expect(await within(sidebar).findByText("Savings")).toBeVisible()
  })

  it("says a file was imported with no Accounts banner when the Accounts fail to read again, only the sidebar's mark", async () => {
    // Given the app on the Imports screen, and a backend whose Accounts fail once a file is imported
    let imported = false
    server.use(
      handleImportFile(() => {
        imported = true
        return undefined // on to the baseline's answer
      }),
      handleListAccounts(() => (imported ? backendUnavailable() : undefined))
    )
    window.history.pushState({}, "", "/imports")
    const user = userEvent.setup()
    renderWithProviders(<App />)
    const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
    await within(sidebar).findByText("Everyday")

    // When the user imports a file into Everyday
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )
    await within(dialog).findByRole("status", { name: "Imported" })
    await user.keyboard("{Escape}")

    // Then the failed re-read shows as the sidebar's mark, and no banner says the Accounts couldn't load
    expect(
      await within(sidebar).findByRole("img", {
        name: "The Accounts couldn't load",
      })
    ).toBeVisible()
    expect(
      screen.queryByRole("alert", { name: "The Accounts couldn't load" })
    ).not.toBeInTheDocument()
  })

  it("says a file was imported without waiting for the reads it starts again", async () => {
    // Given a backend that holds the Accounts' read once a file is imported
    let imported = false
    const never = new Promise<never>(() => {})
    server.use(
      handleImportFile(() => {
        imported = true
        return undefined // on to the baseline
      }),
      handleListAccounts(async () => {
        if (imported) await never
        return undefined // on to the baseline
      })
    )
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)

    // When the user imports a file into Everyday
    const dialog = await importIntoEveryday(
      user,
      new File(["x"], "statement.csv", { type: "text/csv" })
    )

    // Then the dialog says it was imported while the Accounts are still being read again
    expect(
      await within(dialog).findByRole("status", { name: "Imported" })
    ).toBeVisible()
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
          .map((row) => cellIn(row, "File").textContent)
      ).toEqual(["statement.csv", "everyday-december.csv"])
    )
  })
})
