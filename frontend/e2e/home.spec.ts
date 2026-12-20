import { expect, test } from "./support/network"

test("the app opens on the workspace's Money in & out screen", async ({
  page,
}) => {
  // Given the app, When the user opens it
  await page.goto("/")
  // Then the workspace sidebar links Money in & out and Imports and lists the user's Accounts,
  // and the Money in & out screen is shown
  const sidebar = page.getByRole("navigation", { name: "Workspace" })
  await expect(
    sidebar.getByRole("link", { name: "Money in & out" })
  ).toHaveAttribute("aria-current", "page")
  await expect(sidebar.getByRole("link", { name: "Imports" })).toBeVisible()
  await expect(sidebar.getByText("Everyday")).toBeVisible()
  await expect(
    page.getByRole("heading", { level: 1, name: "Money in & out" })
  ).toBeVisible()
  await expect(page).toHaveURL(/\/$/)

  // And the Imports link opens the Imports screen
  await sidebar.getByRole("link", { name: "Imports" }).click()
  await expect(
    page.getByRole("heading", { level: 1, name: "Imports" })
  ).toBeVisible()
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
