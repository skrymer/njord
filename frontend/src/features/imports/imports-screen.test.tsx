import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HttpResponse } from "msw"

import { handleListImports } from "@/api/generated/msw.gen"
import { server } from "../../../test/mocks/node"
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

  it("says the Imports couldn't load, and shows them once a retry succeeds", async () => {
    // Given the Imports API fails once, then answers
    server.use(
      handleListImports(
        () => HttpResponse.json({ message: "unavailable" }, { status: 503 }),
        { once: true }
      )
    )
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
