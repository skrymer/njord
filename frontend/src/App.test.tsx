import { screen, within } from "@testing-library/react"

import { HttpResponse } from "msw"

import { handleListAccounts } from "@/api/generated/msw.gen"

import { server } from "../test/mocks/node"
import { renderWithProviders } from "../test/render"
import { App } from "./App"

it("opens on the workspace: a sidebar with the screens and the user's Accounts", async () => {
  // Given the app opened at /, as the shell loads it, for a user with an Everyday Account
  window.history.pushState({}, "", "/")
  // When it renders
  renderWithProviders(<App />)
  // Then the sidebar holds Money in & out (not built yet, so not a link) and links Imports, and
  // lists the Accounts
  const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
  expect(
    within(sidebar).getByRole("button", { name: "Money in & out" })
  ).toBeDisabled()
  expect(within(sidebar).getByRole("link", { name: "Imports" })).toBeVisible()
  expect(await within(sidebar).findByText("Everyday")).toBeVisible()
})

it("lists no Account in the sidebar while the Accounts can't load", async () => {
  // Given the Accounts won't load
  server.use(
    handleListAccounts(() =>
      HttpResponse.json({ message: "unavailable" }, { status: 503 })
    )
  )
  window.history.pushState({}, "", "/imports")

  // When the app opens
  renderWithProviders(<App />)

  // Then the sidebar holds the screens and no Account
  const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
  expect(
    within(sidebar)
      .getAllByRole("button")
      .map((button) => button.textContent)
  ).toEqual(["Money in & out"])
})

it("opens on the Imports screen until Money in & out is built", async () => {
  // Given the app opened at /
  window.history.pushState({}, "", "/")
  // When it renders
  renderWithProviders(<App />)
  // Then the Imports screen is shown, at /imports
  expect(
    await screen.findByRole("heading", { level: 1, name: "Imports" })
  ).toBeVisible()
  expect(window.location.pathname).toBe("/imports")
})

it("shows the design system at /design, section by section", async () => {
  // Given the app opened at /design, and jsdom's missing 2D canvas quietened for the contrast
  // checks, which then measure nothing
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)
  window.history.pushState({}, "", "/design")
  // When it renders
  renderWithProviders(<App />)
  // Then the design page is shown with each of its sections
  expect(
    // The page is its own chunk, which a cold run takes a few seconds to transform.
    await screen.findByRole(
      "heading",
      { level: 1, name: "njord design system" },
      { timeout: 10_000 }
    )
  ).toBeVisible()
  for (const section of [
    "Foundations",
    "Actions",
    "Inputs",
    "Navigation",
    "Data display",
    "Feedback",
    "Overlays",
    "Do and don't",
    "Example screen",
  ]) {
    expect(
      screen.getByRole("heading", { level: 2, name: section })
    ).toBeVisible()
  }
  window.history.pushState({}, "", "/")
})
