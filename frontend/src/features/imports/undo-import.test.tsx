import { screen, waitFor, within } from "@testing-library/react"
import userEvent, { type UserEvent } from "@testing-library/user-event"

import type { Import } from "@/api/generated"
import { handleListImports, handleUndoImport } from "@/api/generated/msw.gen"
import {
  firstImport,
  flaggedImport,
  importsThatUndo,
  mismatchReason,
  refusedImport,
  undoneImport,
} from "../../../test/mocks/handlers/imports"
import { server } from "../../../test/mocks/node"
import { backendUnavailable } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { cellIn } from "../../../test/table"
import { ImportsScreen } from "./imports-screen"

/** Opens [item]'s details from the Imports screen of a backend holding it. */
async function openDetails(item: Import) {
  server.use(...importsThatUndo([item]))
  const user = userEvent.setup()
  renderWithProviders(<ImportsScreen />)
  await user.click(await screen.findByRole("button", { name: item.fileName }))
  const details = await screen.findByRole("dialog", { name: item.fileName })
  return { user, details }
}

/** Presses Undo in [details], and returns the dialog that asks. */
async function pressUndo(user: UserEvent, details: HTMLElement) {
  await user.click(within(details).getByRole("button", { name: "Undo" }))
  return screen.findByRole("dialog", { name: "Undo this import?" })
}

/** Presses Undo in [details], and again in the dialog that asks, which it returns. */
async function confirmUndo(user: UserEvent, details: HTMLElement) {
  const asking = await pressUndo(user, details)
  await user.click(within(asking).getByRole("button", { name: "Undo" }))
  return asking
}

describe("undoing an Import", () => {
  it.each([
    ["an imported Import", firstImport],
    ["a Flagged import", flaggedImport],
  ])("is offered in the details of %s", async (_, item) => {
    // Given such an Import
    // When the user opens its details
    const { details } = await openDetails(item)

    // Then they offer an Undo
    expect(
      within(details).queryByRole("button", { name: "Undo" })
    ).toBeVisible()
  })

  it.each([
    ["a Refused import", refusedImport],
    ["an undone Import", undoneImport],
  ])("isn't offered in the details of %s", async (_, item) => {
    // Given such an Import
    // When the user opens its details
    const { details } = await openDetails(item)

    // Then they offer no Undo
    expect(
      within(details).queryByRole("button", { name: "Undo" })
    ).not.toBeInTheDocument()
  })

  it.each([
    [42, "This removes the 42 transactions it added."],
    [1, "This removes the 1 transaction it added."],
    [0, "It added no transactions, so this only marks it Undone."],
  ])(
    "asks first, saying what undoing one that added %i removes",
    async (added, says) => {
      // Given an Import that added that many
      const { user, details } = await openDetails({ ...firstImport, added })

      // When the user presses Undo
      await user.click(within(details).getByRole("button", { name: "Undo" }))

      // Then a dialog asks, saying what goes
      expect(
        screen.queryByRole("dialog", { name: "Undo this import?" })
      ).toHaveAccessibleDescription(says)
    }
  )

  it("marks the Import Undone in its details, which stay open with its reason, and in the table", async () => {
    // Given a Flagged import's details
    const { user, details } = await openDetails(flaggedImport)

    // When the user presses Undo, and confirms
    const asking = await confirmUndo(user, details)

    // Then the dialog is gone, and the details say Undone, with the reason and no Undo
    expect(await within(details).findByText("Undone")).toBeVisible()
    expect(asking).not.toBeInTheDocument()
    expect(details).toHaveTextContent(mismatchReason)
    expect(
      within(details).queryByRole("button", { name: "Undo" })
    ).not.toBeInTheDocument()

    // And once they are closed, so does its row
    await user.keyboard("{Escape}")
    const row = await screen.findByRole("row", { name: /saver-december\.csv/ })
    expect(cellIn(row, "Status")).toHaveTextContent(/^Undone$/)
  })

  it("leaves the Import as it was when the user cancels", async () => {
    // Given an Import's details, and the dialog that asks before undoing it
    const { user, details } = await openDetails(firstImport)
    const asking = await pressUndo(user, details)

    // When the user cancels
    await user.click(within(asking).getByRole("button", { name: "Cancel" }))

    // Then the dialog is gone, and the details still say Imported and offer the Undo
    await waitFor(() => expect(asking).not.toBeInTheDocument())
    expect(within(details).getByText("Imported")).toBeVisible()
    expect(within(details).getByRole("button", { name: "Undo" })).toBeVisible()
  })

  it("disables both of the dialog's buttons while the undo runs", async () => {
    // Given an Import's details, and a backend that never answers an undo
    const { user, details } = await openDetails(firstImport)
    server.use(handleUndoImport(() => new Promise<never>(() => {})))

    // When the user undoes it
    const asking = await confirmUndo(user, details)

    // Then neither Undo nor Cancel can be pressed
    await waitFor(() =>
      expect(
        within(asking).getByRole("button", { name: "Undo" })
      ).toBeDisabled()
    )
    expect(
      within(asking).queryByRole("button", { name: "Cancel" })
    ).toBeDisabled()
  })

  it("says when an undo failed and why, and undoes the Import on retry", async () => {
    // Given an Import's details, and a backend that fails the first undo
    const { user, details } = await openDetails(firstImport)
    server.use(handleUndoImport(() => backendUnavailable(), { once: true }))

    // When the user undoes it
    const asking = await confirmUndo(user, details)

    // Then the dialog stays, saying it wasn't undone, and the Import is still Imported
    await waitFor(() =>
      expect(within(asking).queryByRole("alert")).toHaveAccessibleName(
        "everyday-december.csv wasn't undone"
      )
    )
    expect(within(details).getByText("Imported")).toBeInTheDocument()

    // And a retry undoes it
    await user.click(within(asking).getByRole("button", { name: "Retry" }))
    expect(await within(details).findByText("Undone")).toBeVisible()
  })

  it("keeps the details open when the Imports can't be read again after the undo, and says so", async () => {
    // Given an Import's details, and a backend whose next read of the Imports fails
    const { user, details } = await openDetails(firstImport)
    server.use(handleListImports(() => backendUnavailable()))

    // When the user undoes it
    await confirmUndo(user, details)

    // Then the screen, behind the details, says the Imports couldn't load
    expect(
      await screen.findByRole("alert", { hidden: true })
    ).toHaveAccessibleName("The Imports couldn't load")

    // And the details are still there, saying Undone
    expect(within(details).queryByText("Undone")).toBeVisible()
  })

  it("shows the Import as Undone from the undo's own answer, before the Imports are read again", async () => {
    // Given an Import's details, and a backend whose next read of the Imports never answers
    const { user, details } = await openDetails(firstImport)
    server.use(handleListImports(() => new Promise<never>(() => {})))

    // When the user undoes it
    await confirmUndo(user, details)

    // Then its details say Undone all the same
    await waitFor(() =>
      expect(within(details).getByText("Undone")).toBeInTheDocument()
    )
  })
})
