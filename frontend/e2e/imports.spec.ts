import {
  handleCreateAccount,
  handleImportFile,
  handleListImports,
} from "@/api/generated/msw.gen"

import { accountsThatGrow } from "../test/mocks/handlers/accounts"
import { firstImport, importsThatGrow } from "../test/mocks/handlers/imports"
import { backendUnavailable } from "../test/mocks/responses"
import { expect, test } from "./support/network"

test("a double-click on Create account creates one Account", async ({
  page,
  network,
}) => {
  // Given a backend whose Accounts grow with each create
  network.use(...accountsThatGrow())
  await page.goto("/imports")

  // When the user names a new Account Savings and double-clicks Create account
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "New account…" }).click()
  await dialog.getByLabel("Name").fill("Savings")
  await dialog.getByRole("button", { name: "Create account" }).dblclick()

  // Then Savings is chosen, and once the dialog is closed the sidebar lists it once
  await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveText(
    "Savings"
  )
  await page.keyboard.press("Escape")
  const sidebar = page.getByRole("navigation", { name: "Workspace" })
  await expect(sidebar.getByRole("button", { name: "Savings" })).toHaveCount(1)
})

test("the user imports a CommBank file and sees it on the Imports screen", async ({
  page,
  network,
}) => {
  // Given the Imports screen, with the user's one earlier Import
  network.use(...importsThatGrow())
  await page.goto("/imports")

  // When the user imports statement.csv into Everyday
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByLabel("CommBank CSV file").setInputFiles({
    name: "statement.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      '"Transaction Date","Description","Amount","Balance"\n'
    ),
  })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "Everyday" }).click()
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the dialog says how many rows it added, and once closed the Imports list it first
  await expect(dialog.getByRole("status", { name: "Imported" })).toContainText(
    "statement.csv: 3 rows added to Everyday"
  )
  await page.keyboard.press("Escape")
  const rows = page.getByRole("table", { name: "Imports" }).getByRole("row")
  await expect(rows.nth(1)).toContainText("statement.csv")
  await expect(rows.nth(2)).toContainText("everyday-december.csv")
})

test("a failed import says so in a banner above the form, and imports on retry", async ({
  page,
  network,
}) => {
  // Given a backend that fails the first import and takes the next
  let attempts = 0
  network.use(
    handleImportFile(() =>
      attempts++ === 0 ? backendUnavailable() : undefined
    )
  )
  await page.goto("/imports")

  // When the user imports statement.csv into Everyday
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  const file = dialog.getByLabel("CommBank CSV file")
  await file.setInputFiles({
    name: "statement.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      '"Transaction Date","Description","Amount","Balance"\n'
    ),
  })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "Everyday" }).click()
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then a banner at the top of the dialog says it wasn't imported, above the form it keeps
  const banner = dialog.getByRole("alert", {
    name: "statement.csv wasn't imported",
  })
  await expect(banner).toBeVisible()
  const bannerBox = await banner.boundingBox()
  const fileBox = await file.boundingBox()
  expect(bannerBox!.y + bannerBox!.height).toBeLessThanOrEqual(fileBox!.y)

  // And a retry imports it
  await banner.getByRole("button", { name: "Retry" }).click()
  await expect(dialog.getByRole("status", { name: "Imported" })).toContainText(
    "statement.csv: 3 rows added to Everyday"
  )
})

test("a double-click on Import imports the file once", async ({
  page,
  network,
}) => {
  // Given the Imports screen, with the user's one earlier Import
  network.use(...importsThatGrow())
  await page.goto("/imports")

  // When the user picks statement.csv and Everyday, and double-clicks Import
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByLabel("CommBank CSV file").setInputFiles({
    name: "statement.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      '"Transaction Date","Description","Amount","Balance"\n'
    ),
  })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "Everyday" }).click()
  await dialog.getByRole("button", { name: "Import" }).dblclick()

  // Then once the dialog is closed, the Imports list statement.csv once, above the earlier one
  await expect(dialog.getByRole("status", { name: "Imported" })).toBeVisible()
  await page.keyboard.press("Escape")
  const rows = page.getByRole("table", { name: "Imports" }).getByRole("row")
  await expect(rows.nth(2)).toContainText("everyday-december.csv")
  await expect(rows.filter({ hasText: "statement.csv" })).toHaveCount(1)
})

test("long Account and file names are cut short on the Imports screen, which stays within the window", async ({
  page,
  network,
}) => {
  // Given an Import whose Account and file have names far wider than their columns
  const accountName = "JointHouseholdBillsAndSavings".repeat(6)
  const fileName = `${"commbank-statement-export-".repeat(9)}.csv`
  network.use(
    handleListImports({
      body: [
        {
          ...firstImport,
          fileName,
          account: { ...firstImport.account, name: accountName },
        },
      ],
    })
  )

  // When the user opens the Imports screen
  await page.goto("/imports")

  // Then Import CSV and every column stay in the window, and each full name shows on hover
  await expect(page.getByRole("button", { name: "Import CSV" })).toBeInViewport(
    { ratio: 1 }
  )
  await expect(page.getByRole("cell", { name: "Imported" })).toBeInViewport({
    ratio: 1,
  })
  await expect(page.getByTitle(accountName)).toBeVisible()
  await expect(page.getByTitle(fileName)).toBeVisible()
})

test("an import's outcome stays inside the dialog when the file has a long name", async ({
  page,
}) => {
  // Given the Imports screen
  await page.goto("/imports")

  // When the user imports a file whose name has nowhere to break and is far wider than the dialog
  const fileName = `${"CommbankStatementExport".repeat(10)}.csv`
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByLabel("CommBank CSV file").setInputFiles({
    name: fileName,
    mimeType: "text/csv",
    buffer: Buffer.from(
      '"Transaction Date","Description","Amount","Balance"\n'
    ),
  })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "Everyday" }).click()
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the outcome's text sits within the dialog's edges, none of it spilling past them
  const outcome = dialog.getByRole("status", { name: "Imported" })
  await expect(outcome).toContainText("3 rows added to Everyday")
  const textRight = await outcome.evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return range.getBoundingClientRect().right
  })
  const dialogBox = (await dialog.boundingBox())!
  expect(textRight).toBeLessThanOrEqual(dialogBox.x + dialogBox.width)
})

test("a failed Create account's banner stays inside the dialog when the name is long", async ({
  page,
  network,
}) => {
  // Given a backend that can't create an Account
  network.use(handleCreateAccount(() => backendUnavailable()))
  await page.goto("/imports")

  // When the user tries to create an Account whose name has nowhere to break
  const name = "JointHouseholdBillsAndSavings".repeat(6)
  await page.getByRole("button", { name: "Import CSV" }).click()
  const dialog = page.getByRole("dialog", { name: "Import CSV" })
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name: "New account…" }).click()
  await dialog.getByLabel("Name").fill(name)
  await dialog.getByRole("button", { name: "Create account" }).click()

  // Then the banner's text, and its Retry, sit within the dialog's edges
  const banner = dialog.getByRole("alert", { name: `${name} wasn't created` })
  await expect(banner).toBeVisible()
  const textRight = await banner.evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return range.getBoundingClientRect().right
  })
  const dialogBox = (await dialog.boundingBox())!
  expect(textRight).toBeLessThanOrEqual(dialogBox.x + dialogBox.width)
  await expect(banner.getByRole("button", { name: "Retry" })).toBeInViewport({
    ratio: 1,
  })
})
