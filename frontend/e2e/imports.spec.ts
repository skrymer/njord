import type { Locator, Page } from "@playwright/test"
import {
  handleCreateAccount,
  handleImportFile,
  handleListImports,
} from "@/api/generated/msw.gen"

import { accountsThatGrow } from "../test/mocks/handlers/accounts"
import {
  firstImport,
  importsThatFlag,
  importsThatGrow,
  importsThatRefuse,
  importsThatUndo,
  mismatchReason,
  otherBankReason,
  refusedImport,
  undoneImport,
} from "../test/mocks/handlers/imports"
import { backendUnavailable } from "../test/mocks/responses"
import { expect, test } from "./support/network"

/** Opens the import dialog from the Imports screen. */
async function openImportDialog(page: Page) {
  await page.getByRole("button", { name: "Import CSV" }).click()
  return page.getByRole("dialog", { name: "Import CSV" })
}

/** Picks a header-only CommBank CSV named [name] in the dialog's file field. */
async function pickFile(dialog: Locator, name = "statement.csv") {
  await dialog.getByLabel("CommBank CSV file").setInputFiles({
    name,
    mimeType: "text/csv",
    buffer: Buffer.from(
      '"Transaction Date","Description","Amount","Balance"\n'
    ),
  })
}

/** Chooses [name] in the dialog's Account select. */
async function chooseAccount(page: Page, dialog: Locator, name: string) {
  await dialog.getByRole("combobox", { name: "Account" }).click()
  await page.getByRole("option", { name }).click()
}

/** Expects [element]'s text, cut short or not, to end within [container]'s right edge. */
async function expectTextWithin(element: Locator, container: Locator) {
  const textRight = await element.evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    return range.getBoundingClientRect().right
  })
  const box = (await container.boundingBox())!
  expect(textRight).toBeLessThanOrEqual(box.x + box.width)
}

test("a refused file says why in the dialog, and its Import lists the reason in its details", async ({
  page,
  network,
}) => {
  // Given a backend that refuses every file as another bank's export
  network.use(...importsThatRefuse())
  await page.goto("/imports")

  // When the user imports other-bank.csv into Everyday
  const dialog = await openImportDialog(page)
  await pickFile(dialog, "other-bank.csv")
  await chooseAccount(page, dialog, "Everyday")
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the dialog says it was refused, why, and that nothing was added, with no Retry
  const outcome = dialog.getByRole("status", { name: "Refused" })
  await expect(outcome).toContainText(otherBankReason)
  await expect(outcome).toContainText("Nothing was added to Everyday")
  await expect(dialog.getByRole("button", { name: "Retry" })).toHaveCount(0)

  // And once closed, the Imports screen lists it as Refused, its reason in the row's details
  await outcome.getByRole("button", { name: "Close" }).click()
  const row = page
    .getByRole("table", { name: "Imports" })
    .getByRole("row")
    .filter({ hasText: "other-bank.csv" })
  await expect(row).toContainText("Refused")
  await row.getByRole("button", { name: "other-bank.csv" }).click()
  const details = page.getByRole("dialog", { name: "other-bank.csv" })
  await expect(details).toContainText(otherBankReason)
})

test("a refused file's reason runs the width of its outcome, not squeezed beside the buttons", async ({
  page,
  network,
}) => {
  // Given a backend that refuses every file as another bank's export
  network.use(...importsThatRefuse())
  await page.goto("/imports")

  // When the user imports other-bank.csv into Everyday
  const dialog = await openImportDialog(page)
  await pickFile(dialog, "other-bank.csv")
  await chooseAccount(page, dialog, "Everyday")
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the reason takes most of the outcome's width
  const outcome = dialog.getByRole("status", { name: "Refused" })
  const reason = outcome.getByText(otherBankReason)
  await expect(reason).toBeVisible()
  const outcomeBox = (await outcome.boundingBox())!
  const reasonBox = (await reason.boundingBox())!
  expect(reasonBox.width).toBeGreaterThan(outcomeBox.width * 0.6)
})

/** A theme colour, such as `destructive`, as the browser computes it, to compare with an element's. */
async function themeColour(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement("div")
    probe.style.color = `var(--${name})`
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, token)
}

/** The colour of [element]'s text, as the browser computes it. */
const colourOf = (element: Locator) =>
  element.evaluate((node) => getComputedStyle(node).color)

/** The Imports row whose file is [fileName]. */
function importRow(page: Page, fileName: string) {
  return page
    .getByRole("table", { name: "Imports" })
    .getByRole("row")
    .filter({ hasText: fileName })
}

test("an Imported import's badge is the quiet secondary one", async ({
  page,
  network,
}) => {
  // Given an Import the backend imported
  network.use(handleListImports({ body: [firstImport] }))

  // When the Imports screen opens
  await page.goto("/imports")

  // Then its badge is in the secondary colours
  const badge = importRow(page, "everyday-december.csv").getByText("Imported")
  const secondary = await themeColour(page, "secondary")
  const secondaryForeground = await themeColour(page, "secondary-foreground")
  await expect
    .poll(() =>
      badge.evaluate((node) => getComputedStyle(node).backgroundColor)
    )
    .toBe(secondary)
  await expect.poll(() => colourOf(badge)).toBe(secondaryForeground)
})

test("a Refused import is in the destructive tint: its badge, and its reason in the details", async ({
  page,
  network,
}) => {
  // Given an Import the backend refused
  network.use(handleListImports({ body: [refusedImport] }))

  // When the Imports screen opens
  await page.goto("/imports")

  // Then its badge is in the destructive colour
  const destructive = await themeColour(page, "destructive")
  const row = importRow(page, "other-bank.csv")
  await expect.poll(() => colourOf(row.getByText("Refused"))).toBe(destructive)

  // And once the user opens its details, so is its reason
  await row.getByRole("button", { name: "other-bank.csv" }).click()
  const details = page.getByRole("dialog", { name: "other-bank.csv" })
  await expect
    .poll(() => colourOf(details.getByText(otherBankReason)))
    .toBe(destructive)
})

test("a refusal quoting one long unbroken value shows it whole within the details", async ({
  page,
  network,
}) => {
  // Given a Refused import whose reason quotes 40 wide characters with no space between them
  const quoted = "W".repeat(40)
  const reason = `Row 2's Date isn't a date: ${quoted}`
  network.use(handleListImports({ body: [{ ...refusedImport, reason }] }))
  await page.goto("/imports")

  // When the user opens its details
  await importRow(page, "other-bank.csv")
    .getByRole("button", { name: "other-bank.csv" })
    .click()

  // Then, once they have slid in, the whole reason is inside them
  const details = page.getByRole("dialog", { name: "other-bank.csv" })
  await expect(details).toBeInViewport({ ratio: 1 })
  await expectTextWithin(details.getByText(reason), details)
})

test("a file of another Account is flagged in the warning tint: in the dialog, its badge and its details", async ({
  page,
  network,
}) => {
  // Given a backend that flags every file, as one of another Account
  network.use(...importsThatFlag())
  await page.goto("/imports")
  const warning = await themeColour(page, "warning")

  // When the user imports saver.csv into Everyday
  const dialog = await openImportDialog(page)
  await pickFile(dialog, "saver.csv")
  await chooseAccount(page, dialog, "Everyday")
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the dialog says it was flagged, and why, in the warning colour
  const outcome = dialog.getByRole("status", { name: "Flagged" })
  await expect
    .poll(() => colourOf(outcome.getByText(mismatchReason)))
    .toBe(warning)

  // And once closed, its row is badged Flagged and its details give the reason, both in that colour
  await page.keyboard.press("Escape")
  const row = importRow(page, "saver.csv")
  await expect.poll(() => colourOf(row.getByText("Flagged"))).toBe(warning)
  await row.getByRole("button", { name: "saver.csv" }).click()
  const details = page.getByRole("dialog", { name: "saver.csv" })
  await expect
    .poll(() => colourOf(details.getByText(mismatchReason)))
    .toBe(warning)
})

test("an undone Import's reason is muted in its details, no longer a warning", async ({
  page,
  network,
}) => {
  // Given an Import that was flagged and then undone
  network.use(handleListImports({ body: [undoneImport] }))
  await page.goto("/imports")

  // When the user opens its details
  await importRow(page, undoneImport.fileName)
    .getByRole("button", { name: undoneImport.fileName })
    .click()

  // Then the reason it was flagged for is in the muted colour
  const muted = await themeColour(page, "muted-foreground")
  const details = page.getByRole("dialog", { name: undoneImport.fileName })
  await expect
    .poll(() => colourOf(details.getByText(mismatchReason)))
    .toBe(muted)
})

test("an undo goes through while the computer is offline, as njord's backend is on it", async ({
  page,
  network,
}) => {
  // Given an Import's details, and a computer that has since lost its network
  network.use(...importsThatUndo([firstImport]))
  await page.goto("/imports")
  await importRow(page, firstImport.fileName)
    .getByRole("button", { name: firstImport.fileName })
    .click()
  await page.evaluate(() => window.dispatchEvent(new Event("offline")))

  // When the user undoes it
  const details = page.getByRole("dialog", { name: firstImport.fileName })
  await details.getByRole("button", { name: "Undo" }).click()
  await page
    .getByRole("dialog", { name: "Undo this import?" })
    .getByRole("button", { name: "Undo" })
    .click()

  // Then its details say Undone
  await expect(details.getByText("Undone")).toBeVisible()
})

test("the Imports load while the computer is offline, as njord's backend is on it", async ({
  page,
  network,
}) => {
  // Given another screen, and a computer that has since lost its network
  network.use(...importsThatUndo([firstImport]))
  await page.goto("/")
  const workspace = page.getByRole("navigation", { name: "Workspace" })
  await expect(workspace).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("offline")))

  // When the user opens the Imports
  await workspace.getByRole("link", { name: "Imports" }).click()

  // Then they are listed
  await expect(importRow(page, firstImport.fileName)).toBeVisible()
})

test("an Import's details keep a long file name clear of their Close button", async ({
  page,
  network,
}) => {
  // Given a refused Import whose file name runs to 255 characters
  const fileName = `${"f".repeat(251)}.csv`
  network.use(handleListImports({ body: [{ ...refusedImport, fileName }] }))
  await page.goto("/imports")

  // When the user opens its details
  await importRow(page, fileName)
    .getByRole("button", { name: fileName })
    .click()

  // Then the title, wrapped, never runs under the Close button
  const details = page.getByRole("dialog", { name: fileName })
  const title = details.getByRole("heading", { name: fileName })
  await expect(title).toBeVisible()
  // The dialog zooms open: boxes read one after the other only compare once it has stopped.
  await details.evaluate((dialog) =>
    Promise.all(dialog.getAnimations().map((opening) => opening.finished))
  )
  const titleBox = (await title.boundingBox())!
  const closeBox = (await details
    .getByRole("button", { name: "Close" })
    .boundingBox())!
  const overlaps =
    titleBox.x < closeBox.x + closeBox.width &&
    closeBox.x < titleBox.x + titleBox.width &&
    titleBox.y < closeBox.y + closeBox.height &&
    closeBox.y < titleBox.y + titleBox.height
  expect(overlaps).toBe(false)
})

test("an Import's file name shows the focus ring once the keyboard reaches it", async ({
  page,
  network,
}) => {
  // Given an Import the backend refused, listed on the Imports screen
  network.use(handleListImports({ body: [refusedImport] }))
  await page.goto("/imports")
  const trigger = importRow(page, "other-bank.csv").getByRole("button", {
    name: "other-bank.csv",
  })
  /** Whether it draws an outline or a ring around itself. */
  const ringed = () =>
    trigger.evaluate((node) => {
      const style = getComputedStyle(node)
      return style.outlineStyle !== "none" || style.boxShadow !== "none"
    })
  expect(await ringed()).toBe(false)

  // When the user tabs from Import CSV to the Import's file name
  await page.getByRole("button", { name: "Import CSV" }).focus()
  await page.keyboard.press("Tab")
  await expect(trigger).toBeFocused()

  // Then it draws the focus ring
  await expect.poll(ringed).toBe(true)
})

test("a double-click on Create account creates one Account", async ({
  page,
  network,
}) => {
  // Given a backend whose Accounts grow with each create
  network.use(...accountsThatGrow())
  await page.goto("/imports")

  // When the user names a new Account Savings and double-clicks Create account
  const dialog = await openImportDialog(page)
  await chooseAccount(page, dialog, "New account…")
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
  const dialog = await openImportDialog(page)
  await pickFile(dialog)
  await chooseAccount(page, dialog, "Everyday")
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the dialog says how many rows it added and skipped, and once closed the Imports list it
  // first, with both counts
  await expect(dialog.getByRole("status", { name: "Imported" })).toContainText(
    "statement.csv: 3 rows added to Everyday, 2 skipped"
  )
  await page.keyboard.press("Escape")
  const rows = page.getByRole("table", { name: "Imports" }).getByRole("row")
  await expect(rows.nth(1)).toContainText("statement.csv")
  await expect(
    rows.nth(1).getByRole("cell", { name: "3", exact: true })
  ).toBeVisible()
  await expect(
    rows.nth(1).getByRole("cell", { name: "2", exact: true })
  ).toBeVisible()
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
  const dialog = await openImportDialog(page)
  const file = dialog.getByLabel("CommBank CSV file")
  await pickFile(dialog)
  await chooseAccount(page, dialog, "Everyday")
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
  const dialog = await openImportDialog(page)
  await pickFile(dialog)
  await chooseAccount(page, dialog, "Everyday")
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

/** Imports enough to make the page scroll, so its scrollbar takes its share of the width. */
const earlierImports = Array.from({ length: 40 }, (_, index) => ({
  ...firstImport,
  id: firstImport.id + 100 + index,
  fileName: `earlier-${index}.csv`,
}))

/** That [page] is longer than its window. */
const expectToScroll = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollHeight >
          document.documentElement.clientHeight
      )
    )
    .toBe(true)

test("a long list of Imports shows the page's scrollbar, which takes its share of the width", async ({
  page,
  network,
}) => {
  // Given Imports enough to scroll
  network.use(handleListImports({ body: earlierImports }))

  // When the user opens the Imports screen
  await page.goto("/imports")

  // Then the scrollbar leaves the page less than the window's width
  await expect
    .poll(() =>
      page.evaluate(
        () => window.innerWidth - document.documentElement.clientWidth
      )
    )
    .toBeGreaterThan(0)
})

test("a file named for its Account and month shows its whole name at the narrowest width the app goes to", async ({
  page,
  network,
}) => {
  // Given the app's narrowest window, an Import of 5,000 rows, a Refused one, and earlier ones enough to scroll
  await page.setViewportSize({ width: 1024, height: 800 })
  const fileName = "everyday-november.csv"
  network.use(
    handleListImports({
      body: [
        { ...firstImport, fileName, added: 5000 },
        refusedImport,
        ...earlierImports,
      ],
    })
  )

  // When the user opens the Imports screen
  await page.goto("/imports")

  // Then the page scrolls, and the file's name ends within the button that would cut it short
  const name = page.getByRole("button", { name: fileName })
  await expect(name).toBeVisible()
  await expectToScroll(page)
  await expectTextWithin(name, name)
})

test("two Accounts whose names differ at the end show them whole, beside their files', at the narrowest width the app goes to", async ({
  page,
  network,
}) => {
  // Given the app's narrowest window, an Import into each of two such Accounts, and earlier ones enough to scroll
  await page.setViewportSize({ width: 1024, height: 800 })
  const accountNames = ["Everyday Offset Joint", "Everyday Offset Mine"]
  const fileName = "everyday-november.csv"
  network.use(
    handleListImports({
      body: [
        ...accountNames.map((name, index) => ({
          ...firstImport,
          id: firstImport.id + index,
          fileName,
          added: 5000,
          account: { ...firstImport.account, name },
        })),
        ...earlierImports,
      ],
    })
  )

  // When the user opens the Imports screen
  await page.goto("/imports")

  // Then the page scrolls, and each name fits the box that would cut it short, across and down
  const table = page.getByRole("table", { name: "Imports" })
  const files = table.getByText(fileName)
  await expect(files).toHaveCount(2)
  await expectToScroll(page)
  for (const shown of [
    ...accountNames.map((name) => table.getByText(name)),
    files.first(),
  ]) {
    await expect(shown).toBeVisible()
    const cutShort = await shown.evaluate(
      (node) =>
        node.scrollWidth > node.clientWidth ||
        node.scrollHeight > node.clientHeight
    )
    expect(cutShort, (await shown.textContent()) ?? "").toBe(false)
  }
})

test("an import's outcome stays inside the dialog when the file has a long name", async ({
  page,
}) => {
  // Given the Imports screen
  await page.goto("/imports")

  // When the user imports a file whose name has nowhere to break and is far wider than the dialog
  const fileName = `${"CommbankStatementExport".repeat(10)}.csv`
  const dialog = await openImportDialog(page)
  await pickFile(dialog, fileName)
  await chooseAccount(page, dialog, "Everyday")
  await dialog.getByRole("button", { name: "Import" }).click()

  // Then the outcome's text sits within the dialog's edges, none of it spilling past them
  const outcome = dialog.getByRole("status", { name: "Imported" })
  await expect(outcome).toContainText("3 rows added to Everyday")
  await expectTextWithin(outcome, dialog)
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
  const dialog = await openImportDialog(page)
  await chooseAccount(page, dialog, "New account…")
  await dialog.getByLabel("Name").fill(name)
  await dialog.getByRole("button", { name: "Create account" }).click()

  // Then the banner's text, and its Retry, sit within the dialog's edges
  const banner = dialog.getByRole("alert", { name: `${name} wasn't created` })
  await expect(banner).toBeVisible()
  await expectTextWithin(banner, dialog)
  await expect(banner.getByRole("button", { name: "Retry" })).toBeInViewport({
    ratio: 1,
  })
})
