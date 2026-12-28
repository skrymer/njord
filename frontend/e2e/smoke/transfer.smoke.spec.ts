import { expect, test } from "@playwright/test"
import { format, setDate, subMonths } from "date-fns"

import type { Account, NewAccount } from "../../src/api/generated"

test("importing a transfer's second side takes it out of the month's figures, and undoing that Import puts it back", async ({
  page,
  request,
}, testInfo) => {
  // Given two Accounts, and 432.10 out of the first last month, a month no other smoke has rows in
  const run = `${process.env.SMOKE_RUN}-${testInfo.testId}-${testInfo.retry}`
  const day = setDate(subMonths(new Date(), 1), 15)
  const month = format(day, "MMMM yyyy")
  const fileOf = (name: string, amount: string) => ({
    name: `${name}-${run}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        '"Transaction Date","Description","Amount","Balance"',
        `"${format(day, "dd/MM/yyyy")}","${name} side ${run}","${amount}","1000.00"`,
      ].join("\n")
    ),
  })
  const accountNamed = async (name: string) => {
    const account: NewAccount = { name, institution: "COMMBANK" }
    const created = await request.post("/api/accounts", { data: account })
    await expect(created).toBeOK()
    return (await created.json()) as Account
  }
  const everyday = await accountNamed(`Everyday ${run}`)
  const saver = await accountNamed(`Saver ${run}`)
  await expect(
    await request.post(`/api/accounts/${everyday.id}/imports`, {
      multipart: { file: fileOf("Everyday", "-432.10") },
    })
  ).toBeOK()

  // and its month on screen, where it counts as Money out until its partner is imported
  await page.goto("/")
  await page.getByRole("combobox", { name: "Month" }).click()
  await page.getByRole("option", { name: month }).click()
  const moneyOut = page
    .getByRole("region", { name: month })
    .getByRole("group", { name: "Money out" })
  const row = page.getByRole("row", {
    name: new RegExp(`Everyday side ${run}`),
  })
  await expect(row).toContainText("−432.10")
  const unpaired = (await moneyOut.textContent())!

  // When the user imports the second Account's file, with the other side
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog
    .getByLabel("CommBank CSV file")
    .setInputFiles(fileOf("Saver", "432.10"))
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: saver.name }).click()
  await dialog.getByRole("button", { name: "Import" }).click()
  await expect(dialog.getByRole("status", { name: "Imported" })).toBeVisible()
  await page.keyboard.press("Escape")

  // Then the first side is a Transfer with the second Account, and no longer Money out
  await expect(row).toContainText(`Transfer · ${saver.name}`)
  await expect(moneyOut).not.toHaveText(unpaired)

  // And once the user undoes that Import, it counts as Money out again
  await page.getByRole("link", { name: "Imports" }).click()
  await page.getByRole("button", { name: `Saver-${run}.csv` }).click()
  await page.getByRole("button", { name: "Undo" }).click()
  await page
    .getByRole("dialog", { name: /Undo/ })
    .getByRole("button", { name: "Undo" })
    .click()
  await expect(page.getByText("Undone").first()).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("link", { name: "Money in & out" }).click()
  await page.getByRole("combobox", { name: "Month" }).click()
  await page.getByRole("option", { name: month }).click()
  await expect(row).toContainText("−432.10")
  await expect(row).not.toContainText("Transfer ·")
  await expect(moneyOut).toHaveText(unpaired)
})
