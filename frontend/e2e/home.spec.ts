import { expect, test } from "./support/network"

test("the app opens on the workspace's Imports screen", async ({ page }) => {
  // Given the app, When the user opens it
  await page.goto("/")
  // Then the workspace sidebar holds Money in & out, Imports and the user's Accounts,
  // and the Imports screen is shown
  const sidebar = page.getByRole("navigation", { name: "Workspace" })
  await expect(
    sidebar.getByRole("button", { name: "Money in & out" })
  ).toBeDisabled()
  await expect(sidebar.getByRole("link", { name: "Imports" })).toBeVisible()
  await expect(sidebar.getByText("Everyday")).toBeVisible()
  await expect(
    page.getByRole("heading", { level: 1, name: "Imports" })
  ).toBeVisible()
  await expect(page).toHaveURL(/\/imports$/)
})

test("the design page is still reachable on its own route", async ({
  page,
}) => {
  // Given the app, When the user opens /design
  await page.goto("/design")
  // Then the design system is shown
  await expect(
    page.getByRole("heading", { level: 1, name: "njord design system" })
  ).toBeVisible()
})
