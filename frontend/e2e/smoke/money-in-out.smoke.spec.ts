import { expect, test } from "@playwright/test"
import { format } from "date-fns"

test("an Import's transactions this month show on Money in & out, in the table and the figures", async ({
  page,
}, testInfo) => {
  // Given a new Account, and a CommBank file of two transactions dated today, whose descriptions
  // no earlier run of the smoke has used
  const run = `${process.env.SMOKE_RUN}-${testInfo.testId}-${testInfo.retry}`
  const accountName = `Smoke ${run}`
  const today = format(new Date(), "dd/MM/yyyy")
  const statement = [
    '"Transaction Date","Description","Amount","Balance"',
    `"${today}","Smoke ${run} bakery","-12.50","987.50"`,
    `"${today}","Smoke ${run} pay","1000.00","1000.00"`,
  ].join("\n")
  await page.goto("/")
  const moneyIn = page
    .getByRole("region", { name: format(new Date(), "MMMM yyyy") })
    .getByRole("group", { name: "Money in" })
  const before = await moneyIn.textContent()

  // When the user imports the file into the new Account from Money in & out
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "New account…" }).click()
  await dialog.getByRole("textbox", { name: "Name" }).fill(accountName)
  await dialog.getByRole("button", { name: "Create account" }).click()
  await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveText(
    accountName
  )
  await dialog.getByLabel("CommBank CSV file").setInputFiles({
    name: `smoke-${run}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(statement),
  })
  await dialog.getByRole("button", { name: "Import" }).click()
  await expect(dialog.getByRole("status", { name: "Imported" })).toBeVisible()
  await page.keyboard.press("Escape")

  // Then this month's table lists both under the Account, signed, and its Money in has changed
  const table = page.getByRole("table", { name: /transactions$/ })
  await expect(
    table.getByRole("row").filter({ hasText: `Smoke ${run} bakery` })
  ).toContainText(`${accountName}−12.50`)
  await expect(
    table.getByRole("row").filter({ hasText: `Smoke ${run} pay` })
  ).toContainText(`${accountName}+1,000.00`)
  await expect(moneyIn).not.toHaveText(before ?? "")
})
