import { writeFile } from "node:fs/promises"
import { join } from "node:path"

import type { NewAccount } from "../../frontend/src/api/generated/types.gen.ts"
import { expect, mainWindow, test } from "./support/app.ts"

/** A CommBank Account, named for the test that owns it. */
const newAccount = (name: string): NewAccount => ({
  institution: "COMMBANK",
  name,
})

test("an empty file imported in the dialog reaches the backend, which refuses it for its header", async ({
  app,
  dirs,
  seed,
}) => {
  // Given a CommBank Account, and a file of no bytes
  await seed("/api/accounts", newAccount("Empty-file Savings"))
  const file = join(dirs.root, "empty.csv")
  await writeFile(file, "")
  const page = await mainWindow(app)
  await page.reload()

  // When the user imports the file into the Account
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  const chooser = page.waitForEvent("filechooser")
  await dialog.getByRole("button", { name: "CommBank CSV file" }).click()
  await (await chooser).setFiles(file)
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "Empty-file Savings" }).click()
  await dialog.getByRole("button", { name: "Import", exact: true }).click()

  // Then the dialog shows the backend's refusal, not that the backend didn't answer
  await expect(dialog.getByRole("status", { name: "Refused" })).toContainText(
    "Row 1: the file is empty, so it has no CommBank header"
  )
})
