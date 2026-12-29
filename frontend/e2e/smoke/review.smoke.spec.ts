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

test("rejecting one of an amount's two matches pairs the other, and the rejected one can be paired from its row later", async ({
  page,
  request,
}, testInfo) => {
  // Given 765.43 into two Accounts and then out of a third, three months ago, a month no other smoke has
  // rows in. The money out comes last, or it pairs with the first money in before the second is there
  const run = runKey(testInfo)
  const day = setDate(subMonths(new Date(), 3), 15)
  const month = format(day, "MMMM yyyy")
  const accounts: Account[] = []
  for (const [name, amount] of [
    ["Saver", "765.43"],
    ["Rabo", "765.43"],
    ["Everyday", "-765.43"],
  ] as const) {
    const created = await createAccount(request, `${name} ${run}`)
    await expect(created).toBeOK()
    const account = (await created.json()) as Account
    accounts.push(account)
    await expect(
      await importFile(
        request,
        account,
        commBankFile(day, `${name} side ${run}`, amount)
      )
    ).toBeOK()
  }
  const [saver, rabo, everyday] = accounts
  const row = (name: string) =>
    page.getByRole("row", { name: new RegExp(`${name} side ${run}`) })
  await page.goto("/")
  await showMonth(page, month)
  await expect(row("Everyday")).toContainText("−765.43")

  // When the user reviews it, and says the first two are not a transfer
  await page.getByRole("button", { name: "Review" }).click()
  const review = page.getByRole("dialog")
  const amount = review.getByRole("region", { name: "$765.43" })
  await amount.getByRole("button", { name: `Everyday side ${run}` }).click()
  await amount.getByRole("button", { name: `Saver side ${run}` }).click()
  await amount.getByRole("button", { name: "Not a transfer" }).click()

  // Then the money out is a Transfer with the third, and the second still counts as money in
  await expect(row("Everyday")).toContainText(`Transfer · ${rabo.name}`)
  await expect(row("Rabo")).toContainText(`Transfer · ${everyday.name}`)
  await expect(row("Saver")).toContainText("+765.43")

  // When the user unpairs that Transfer, and pairs the second from the row it is in
  await row("Rabo").click()
  await page
    .getByRole("dialog", { name: "Transfer" })
    .getByRole("button", { name: "Unpair" })
    .click()
  await expect(row("Saver")).toContainText(`Not a transfer · ${everyday.name}`)
  await row("Saver").click()
  await page
    .getByRole("dialog", { name: "Not a transfer" })
    .getByRole("button", { name: "Pair" })
    .click()

  // Then those two are the Transfer, and the third counts as money in
  await expect(row("Everyday")).toContainText(`Transfer · ${saver.name}`)
  await expect(row("Saver")).toContainText(`Transfer · ${everyday.name}`)
  await expect(row("Rabo")).toContainText("+765.43")
})
