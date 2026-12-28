import { expect, test } from "@playwright/test"
import { format, setDate, subMonths } from "date-fns"

import type { Account, NewAccount } from "../../src/api/generated"

test("a Transfer the user unpairs counts again in both directions, and a later Import never pairs the two again", async ({
  page,
  request,
}, testInfo) => {
  // Given a Transfer of 321.09 between two Accounts, two months ago, a month no other smoke has rows in
  const run = `${process.env.SMOKE_RUN}-${testInfo.testId}-${testInfo.retry}`
  const day = setDate(subMonths(new Date(), 2), 15)
  const month = format(day, "MMMM yyyy")
  const accountNamed = async (name: string) => {
    const account: NewAccount = { name, institution: "COMMBANK" }
    const created = await request.post("/api/accounts", { data: account })
    await expect(created).toBeOK()
    return (await created.json()) as Account
  }
  const importRow = async (
    account: Account,
    description: string,
    amount: string
  ) =>
    expect(
      await request.post(`/api/accounts/${account.id}/imports`, {
        multipart: {
          file: {
            name: `${description}.csv`,
            mimeType: "text/csv",
            buffer: Buffer.from(
              [
                '"Transaction Date","Description","Amount","Balance"',
                `"${format(day, "dd/MM/yyyy")}","${description}","${amount}","1000.00"`,
              ].join("\n")
            ),
          },
        },
      })
    ).toBeOK()
  const everyday = await accountNamed(`Everyday ${run}`)
  const saver = await accountNamed(`Saver ${run}`)
  await importRow(everyday, `Out ${run}`, "-321.09")
  await importRow(saver, `In ${run}`, "321.09")
  const showMonth = async () => {
    await page.goto("/")
    await page.getByRole("combobox", { name: "Month" }).click()
    await page.getByRole("option", { name: month }).click()
  }
  await showMonth()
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
  await importRow(everyday, `Later ${run}`, "-5.00")
  await showMonth()
  await expect(
    page.getByRole("row", { name: new RegExp(`Later ${run}`) })
  ).toBeVisible()
  await expect(out).toContainText("−321.09")
  await expect(into).toContainText("+321.09")
})
