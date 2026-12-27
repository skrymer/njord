import { expect, test } from "@playwright/test"

// A made-up CommBank export in the newer NetBank layout: every field quoted, newest first.
const statement = [
  '"Transaction Date","Description","Amount","Balance"',
  '"03/12/2026","Corner Bakery","-12.50","987.50"',
  '"01/12/2026","Pay from Acme","1000.00","1000.00"',
].join("\n")

test("the user creates an Account, imports a CommBank file into it, sees the Import listed and undoes it", async ({
  page,
}, testInfo) => {
  // Given a new Account's name and file name no earlier run of the smoke has used
  const run = `${process.env.SMOKE_RUN}-${testInfo.testId}-${testInfo.retry}`
  const accountName = `Smoke ${run}`
  const fileName = `smoke-${run}.csv`
  await page.goto("/imports")

  // When the user creates the Account in the import dialog and imports the file into it
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "New account…" }).click()
  await dialog.getByRole("textbox", { name: "Name" }).fill(accountName)
  await dialog.getByRole("button", { name: "Create account" }).click()
  await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveText(
    accountName
  )
  const file = {
    name: fileName,
    mimeType: "text/csv",
    buffer: Buffer.from(statement),
  }
  await dialog.getByLabel("CommBank CSV file").setInputFiles(file)
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the backend added both rows, the sidebar lists the Account, and the Imports list the
  // Import first
  await expect(dialog.getByRole("status", { name: "Imported" })).toContainText(
    `${fileName}: 2 rows added to ${accountName}`
  )
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("navigation", { name: "Workspace" }).getByText(accountName)
  ).toBeVisible()
  const newest = page
    .getByRole("table", { name: "Imports" })
    .getByRole("row")
    .nth(1)
  await expect(newest).toContainText(fileName)
  await expect(newest).toContainText(accountName)
  await expect(newest).toContainText("Imported")

  // And importing the same file into the Account again adds nothing and skips both rows
  await page.getByRole("button", { name: "Import CSV" }).click()
  await dialog.getByLabel("CommBank CSV file").setInputFiles(file)
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: accountName }).click()
  await dialog.getByRole("button", { name: "Import" }).click()
  await expect(dialog.getByRole("status", { name: "Imported" })).toContainText(
    `${fileName}: 0 rows added to ${accountName}, 2 skipped`
  )
  await page.keyboard.press("Escape")

  // And once the first Import is undone, the file's rows go in again
  const own = page
    .getByRole("table", { name: "Imports" })
    .getByRole("row")
    .filter({ hasText: fileName })
  await expect(own).toHaveCount(2)
  const first = own.last()
  await first.getByRole("button", { name: fileName }).click()
  const details = page.getByRole("dialog", { name: fileName })
  await details.getByRole("button", { name: "Undo" }).click()
  await page
    .getByRole("dialog", { name: "Undo this import?" })
    .getByRole("button", { name: "Undo" })
    .click()
  await expect(details.getByText("Undone")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(first).toContainText("Undone")
  await page.getByRole("button", { name: "Import CSV" }).click()
  await dialog.getByLabel("CommBank CSV file").setInputFiles(file)
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: accountName }).click()
  await dialog.getByRole("button", { name: "Import" }).click()
  await expect(dialog.getByRole("status", { name: "Imported" })).toContainText(
    `${fileName}: 2 rows added to ${accountName}, 0 skipped`
  )
})
