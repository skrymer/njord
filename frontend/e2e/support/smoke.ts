import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
import { format } from "date-fns"

import type { Account, NewAccount } from "../../src/api/generated"

/** What keeps a test's rows its own, on any database and on a retry. */
export const runKey = (testInfo: TestInfo) =>
  `${process.env.SMOKE_RUN}-${testInfo.testId}-${testInfo.retry}`

/** Creates an Account at CommBank named [name], and returns the answer for the test to check. */
export function createAccount(request: APIRequestContext, name: string) {
  const account: NewAccount = { name, institution: "COMMBANK" }
  return request.post("/api/accounts", { data: account })
}

/** A CommBank file of one transaction, [amount] on [day], named for its [description]. */
export const commBankFile = (
  day: Date,
  description: string,
  amount: string
) => ({
  name: `${description}.csv`,
  mimeType: "text/csv",
  buffer: Buffer.from(
    [
      '"Transaction Date","Description","Amount","Balance"',
      `"${format(day, "dd/MM/yyyy")}","${description}","${amount}","1000.00"`,
    ].join("\n")
  ),
})

/** Imports [file] into [account], and returns the answer for the test to check. */
export function importFile(
  request: APIRequestContext,
  account: Account,
  file: ReturnType<typeof commBankFile>
) {
  return request.post(`/api/accounts/${account.id}/imports`, {
    multipart: { file },
  })
}

/** Chooses [month], as "August 2026", on the Money in & out screen. */
export async function showMonth(page: Page, month: string) {
  await page.getByRole("combobox", { name: "Month" }).click()
  await page.getByRole("option", { name: month }).click()
}
