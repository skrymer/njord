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

test("a Transfer the user unpairs counts again in both directions, and a later Import never pairs the two again", async ({
  page,
  request,
}, testInfo) => {
  // Given a Transfer of 321.09 between two Accounts, two months ago, a month no other smoke has rows in
  const run = runKey(testInfo)
  const day = setDate(subMonths(new Date(), 2), 15)
  const month = format(day, "MMMM yyyy")
  const created = [
    await createAccount(request, `Everyday ${run}`),
    await createAccount(request, `Saver ${run}`),
  ]
  for (const answer of created) await expect(answer).toBeOK()
  const [everyday, saver] = (await Promise.all(
    created.map((answer) => answer.json())
  )) as Account[]
  await expect(
    await importFile(
      request,
      everyday,
      commBankFile(day, `Out ${run}`, "-321.09")
    )
  ).toBeOK()
  await expect(
    await importFile(request, saver, commBankFile(day, `In ${run}`, "321.09"))
  ).toBeOK()
  await page.goto("/")
  await showMonth(page, month)
  const out = page.getByRole("row", { name: new RegExp(`Out ${run}`) })
  const into = page.getByRole("row", { name: new RegExp(`In ${run}`) })
  await expect(out).toContainText(`Transfer · ${saver.name}`)

  // When the user unpairs it from its money in
  await into.click()
  await page
    .getByRole("dialog", { name: "Transfer" })
    .getByRole("button", { name: "Unpair" })
    .click()

  // Then both rows are signed, and no Transfer
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(out).toContainText("−321.09")
  await expect(into).toContainText("+321.09")

  // And they still are after a later Import
  await expect(
    await importFile(
      request,
      everyday,
      commBankFile(day, `Later ${run}`, "-5.00")
    )
  ).toBeOK()
  await page.goto("/")
  await showMonth(page, month)
  await expect(
    page.getByRole("row", { name: new RegExp(`Later ${run}`) })
  ).toBeVisible()
  await expect(out).toContainText("−321.09")
  await expect(into).toContainText("+321.09")
})
