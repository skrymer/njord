import { expect, test } from "@playwright/test"
import { format } from "date-fns"

import type { Account, NewAccount } from "../../src/api/generated"

const today = format(new Date(), "dd/MM/yyyy")

// A made-up CommBank export in the newer NetBank layout: every field quoted, newest first. Dated today, so it
// never lands in last month, whose figures the transfer smoke compares.
const statement = [
  '"Transaction Date","Description","Amount","Balance"',
  `"${today}","Corner Bakery","-12.50","987.50"`,
  `"${today}","Pay from Acme","1000.00","1000.00"`,
].join("\n")

test("the user creates an Account, imports a CommBank file into it and sees the Import listed", async ({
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
})

test("the user undoes an Import, whose file's rows then go in again", async ({
  page,
  request,
}, testInfo) => {
  // Given an Account of this run's own, with a file imported into it
  const run = `${process.env.SMOKE_RUN}-${testInfo.testId}-${testInfo.retry}`
  const account: NewAccount = { name: `Smoke ${run}`, institution: "COMMBANK" }
  const file = {
    name: `smoke-${run}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(statement),
  }
  const created = await request.post("/api/accounts", { data: account })
  await expect(created).toBeOK()
  const { id } = (await created.json()) as Account
  await expect(
    await request.post(`/api/accounts/${id}/imports`, { multipart: { file } })
  ).toBeOK()
  await page.goto("/imports")

  // When the user undoes that Import from its details
  const row = page
    .getByRole("table", { name: "Imports" })
    .getByRole("row")
    .filter({ hasText: file.name })
  await row.getByRole("button", { name: file.name }).click()
  const details = page.getByRole("dialog", { name: file.name })
  await details.getByRole("button", { name: "Undo" }).click()
  await page
    .getByRole("dialog", { name: "Undo this import?" })
    .getByRole("button", { name: "Undo" })
    .click()

  // Then its details and its row say Undone
  await expect(details.getByText("Undone")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(row).toContainText("Undone")

  // And importing the file again adds both rows, skipping none
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByLabel("CommBank CSV file").setInputFiles(file)
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: account.name }).click()
  await dialog.getByRole("button", { name: "Import" }).click()
  await expect(dialog.getByRole("status", { name: "Imported" })).toContainText(
    `${file.name}: 2 rows added to ${account.name}, 0 skipped`
  )
})
