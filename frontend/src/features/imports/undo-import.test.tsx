import { useQuery } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent, { type UserEvent } from "@testing-library/user-event"

import type { Import } from "@/api/generated"
import { monthTransactionsOptions } from "@/api/generated/@tanstack/react-query.gen"
import { handleListImports, handleUndoImport } from "@/api/generated/msw.gen"
import {
  firstImport,
  flaggedImport,
  importsThatUndo,
  mismatchReason,
  refusedImport,
  undoneImport,
} from "../../../test/mocks/handlers/imports"
import {
  laterImport,
  moneyThatShrinksOnUndo,
} from "../../../test/mocks/handlers/money-in-out"
import { server } from "../../../test/mocks/node"
import { backendUnavailable, problem } from "../../../test/mocks/responses"
import { renderWithProviders } from "../../../test/render"
import { cellIn } from "../../../test/table"
import { ImportsScreen } from "./imports-screen"

/** Money another feature has on screen: December's transactions. */
function December() {
  const { data = [] } = useQuery(
    monthTransactionsOptions({ query: { month: "2026-12" } })
  )
  if (data.length === 0) return null
  return (
    <ul aria-label="December">
      {data.map(({ id, description }) => (
        <li key={id}>{description}</li>
      ))}
    </ul>
  )
}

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

  it("keeps the keyboard in the details once the Import is undone", async () => {
    // Given an Import undone from its details
    const { user, details } = await openDetails(firstImport)
    await confirmUndo(user, details)
    await within(details).findByText("Undone")

    // When the user presses Tab
    await waitFor(() => expect(details).toHaveFocus())
    await user.tab()

    // Then they are on the details' Close
    expect(within(details).getByRole("button", { name: "Close" })).toHaveFocus()
  })

  it("reads the money on screen again, which no longer counts what the Import added", async () => {
    // Given December's transactions beside the Imports, 3 of them added by the latest Import
    server.use(...moneyThatShrinksOnUndo())
    const user = userEvent.setup()
    renderWithProviders(
      <>
        <December />
        <ImportsScreen />
      </>
    )
    const december = await screen.findByRole("list", { name: "December" })
    const before = within(december).getAllByRole("listitem").length

    // When the user undoes that Import, and closes its details
    await user.click(
      await screen.findByRole("button", { name: laterImport.fileName })
    )
    const details = await screen.findByRole("dialog", {
      name: laterImport.fileName,
    })
    await confirmUndo(user, details)
    await within(details).findByText("Undone")
    await user.keyboard("{Escape}")

    // Then those 3 are gone from December
    await waitFor(() =>
      expect(within(december).getAllByRole("listitem")).toHaveLength(before - 3)
    )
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
    // And there is no Close
    expect(
      within(asking).queryByRole("button", { name: "Close" })
    ).not.toBeInTheDocument()
  })

  it("asks afresh after a failed undo was cancelled, without the failure", async () => {
    // Given an undo that failed, and that the user then cancelled
    const { user, details } = await openDetails(firstImport)
    server.use(handleUndoImport(() => backendUnavailable(), { once: true }))
    const failed = await confirmUndo(user, details)
    await within(failed).findByRole("alert")
    await user.click(within(failed).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(failed).not.toBeInTheDocument())

    // When the user presses Undo again
    const asking = await pressUndo(user, details)

    // Then the dialog says nothing of the failure
    expect(within(asking).queryByRole("alert")).not.toBeInTheDocument()
  })

  it("stays open on Escape while the undo runs, so a failure still shows", async () => {
    // Given an undo on its way, which the backend hasn't answered yet
    const { user, details } = await openDetails(firstImport)
    let fail = () => {}
    const failing = new Promise<void>((resolve) => (fail = resolve))
    server.use(handleUndoImport(() => failing.then(() => backendUnavailable())))
    const asking = await confirmUndo(user, details)

    // When the user presses Escape, and the undo then fails
    await user.keyboard("{Escape}")
    fail()

    // Then the dialog is still there, saying the Import wasn't undone
    expect(await screen.findByRole("alert")).toHaveAccessibleName(
      "everyday-december.csv wasn't undone"
    )
    expect(asking).toBeVisible()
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

  it("offers no Retry for an undo the backend refuses, since the same undo is refused again", async () => {
    // Given an Import that was undone elsewhere, and Imports that can't be read again
    const { user, details } = await openDetails(firstImport)
    server.use(
      handleUndoImport(() => problem(409, "The import can't be undone.")),
      handleListImports(() => backendUnavailable())
    )

    // When the user undoes it
    const asking = await confirmUndo(user, details)

    // Then the dialog's banner offers no Retry
    const banner = await within(asking).findByRole("alert")
    expect(
      within(banner).queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument()
  })

  it("shows an Import that was already undone elsewhere as Undone, once its undo is refused", async () => {
    // Given an Import's details, and a backend where it has been undone since they were read
    const { user, details } = await openDetails(firstImport)
    server.use(
      ...importsThatUndo([
        { ...firstImport, status: "UNDONE", undoable: false },
      ])
    )

    // When the user undoes it, which the backend refuses
    await confirmUndo(user, details)

    // Then its details say Undone, and the dialog is gone
    expect(await within(details).findByText("Undone")).toBeVisible()
    expect(
      screen.queryByRole("dialog", { name: "Undo this import?" })
    ).not.toBeInTheDocument()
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

  it("leaves another Import as it is while the Imports are read again", async () => {
    // Given an Import's details over a list that also has a Refused import
    server.use(...importsThatUndo([firstImport, refusedImport]))
    const user = userEvent.setup()
    renderWithProviders(<ImportsScreen />)
    await user.click(
      await screen.findByRole("button", { name: firstImport.fileName })
    )
    const details = await screen.findByRole("dialog", {
      name: firstImport.fileName,
    })

    // When the user undoes the first, and the next read of the Imports never answers
    server.use(handleListImports(() => new Promise<never>(() => {})))
    await confirmUndo(user, details)
    await within(details).findByText("Undone")
    await user.keyboard("{Escape}")

    // Then the other is still there, Refused
    const other = await screen.findByRole<HTMLTableRowElement>("row", {
      name: /other-bank\.csv/,
    })
    expect(cellIn(other, "Status")).toHaveTextContent("Refused")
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
