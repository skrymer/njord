import { expect, test } from "./support/network"

test("d typed into a plain-text editable region leaves the theme alone", async ({
  page,
}) => {
  // Given a light page with a plain-text editable region, which only the browser's isContentEditable names
  await page.goto("/")
  await expect(page.locator("html")).toHaveClass(/light/)
  await page.evaluate(() => {
    const region = document.createElement("div")
    region.setAttribute("contenteditable", "plaintext-only")
    region.setAttribute("aria-label", "Note")
    document.body.append(region)
  })
  const note = page.getByLabel("Note")
  await note.click()
  // When the user types d into it
  await page.keyboard.press("d")
  // Then the region takes the letter and the page stays light
  await expect(note).toHaveText("d")
  await expect(page.locator("html")).toHaveClass(/light/)
  await expect(page.locator("html")).not.toHaveClass(/dark/)
})
