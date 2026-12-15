import { expect, test } from "./support/network"

test("the app opens on the design page", async ({ page }) => {
  // Given the app, When the user opens it
  await page.goto("/")
  // Then the design page, its only screen so far, is shown
  await expect(
    page.getByRole("heading", { level: 1, name: "njord design system" })
  ).toBeVisible()
})
