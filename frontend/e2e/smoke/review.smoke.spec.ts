import { expect, test } from "@playwright/test"
import { format, setDate, subMonths } from "date-fns"

import type { Account } from "../../src/api/generated"
import {
  amountOf,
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
  // Given one amount into Saver and into Rabo and then out of Everyday, three months ago, a month no
  // other smoke has rows in. Everyday's comes last, or it pairs with Saver's before Rabo's is there
  const run = runKey(testInfo)
  const dollars = amountOf(run)
  const day = setDate(subMonths(new Date(), 3), 15)
  const month = format(day, "MMMM yyyy")
  const accounts: Account[] = []
  for (const [name, amount] of [
    ["Saver", dollars],
    ["Rabo", dollars],
    ["Everyday", `-${dollars}`],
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
  await expect(row("Everyday")).toContainText(`−${dollars}`)

  // When the user reviews it, and says Everyday's and Saver's are not a transfer
  await page.getByRole("button", { name: "Review" }).click()
  const review = page.getByRole("dialog")
  const amount = review.getByRole("region", { name: `$${dollars}` })
  await amount.getByRole("button", { name: `Everyday side ${run}` }).click()
  await amount.getByRole("button", { name: `Saver side ${run}` }).click()
  await amount.getByRole("button", { name: "Not a transfer" }).click()

  // Then Everyday's is a Transfer with Rabo's, and Saver's still counts as money in
  await expect(row("Everyday")).toContainText(`Transfer · ${rabo.name}`)
  await expect(row("Rabo")).toContainText(`Transfer · ${everyday.name}`)
  await expect(row("Saver")).toContainText(`+${dollars}`)

  // When the user unpairs that Transfer, and pairs Saver's from its row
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

  // Then Saver's is the Transfer with Everyday's, and Rabo's counts as money in
  await expect(row("Everyday")).toContainText(`Transfer · ${saver.name}`)
  await expect(row("Saver")).toContainText(`Transfer · ${everyday.name}`)
  await expect(row("Rabo")).toContainText(`+${dollars}`)
})
