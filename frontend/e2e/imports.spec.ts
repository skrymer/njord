import { importsThatGrow } from "../test/mocks/handlers/imports"
import { expect, test } from "./support/network"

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
