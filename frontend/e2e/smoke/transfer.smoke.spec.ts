import { expect, test } from "@playwright/test"
import { format, setDate, subMonths } from "date-fns"

import type { Account } from "../../src/api/generated"
import {
  commBankFile,
  createAccount,
  importFile,
  runKey,
  showMonth,
} from "../support/smoke"

test("importing a transfer's second side takes it out of the month's figures, and undoing that Import puts it back", async ({
  page,
  request,
}, testInfo) => {
  // Given two Accounts, and 432.10 out of the first last month, a month no other smoke has rows in
  const run = runKey(testInfo)
  const day = setDate(subMonths(new Date(), 1), 15)
  const month = format(day, "MMMM yyyy")
  const fileOf = (name: string, amount: string) =>
    commBankFile(day, `${name} side ${run}`, amount)
  const created = [
    await createAccount(request, `Everyday ${run}`),
    await createAccount(request, `Saver ${run}`),
  ]
  for (const answer of created) await expect(answer).toBeOK()
  const [everyday, saver] = (await Promise.all(
    created.map((answer) => answer.json())
  )) as Account[]
  await expect(
    await importFile(request, everyday, fileOf("Everyday", "-432.10"))
  ).toBeOK()

  // and its month on screen, where it counts as Money out until its partner is imported
  await page.goto("/")
  await showMonth(page, month)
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
  await page.getByRole("button", { name: `Saver side ${run}.csv` }).click()
  await page.getByRole("button", { name: "Undo" }).click()
  await page
    .getByRole("dialog", { name: /Undo/ })
    .getByRole("button", { name: "Undo" })
    .click()
  await expect(page.getByText("Undone").first()).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("link", { name: "Money in & out" }).click()
  await showMonth(page, month)
  await expect(row).toContainText("−432.10")
  await expect(row).not.toContainText("Transfer ·")
  await expect(moneyOut).toHaveText(unpaired)
})
