import "./node-uploads"

import { screen, within } from "@testing-library/react"
import type { UserEvent } from "@testing-library/user-event"

/** Imports a file into Everyday with the screen's Import CSV, and closes its dialog. */
export async function importIntoEveryday(user: UserEvent) {
  await user.click(screen.getByRole("button", { name: "Import CSV" }))
  const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
  await user.upload(
    within(dialog).getByLabelText("CommBank CSV file"),
    new File(["x"], "statement.csv", { type: "text/csv" })
  )
  await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
  await user.click(await screen.findByRole("option", { name: "Everyday" }))
  await user.click(within(dialog).getByRole("button", { name: "Import" }))
  await within(dialog).findByRole("status", { name: "Imported" })
  await user.keyboard("{Escape}")
}
