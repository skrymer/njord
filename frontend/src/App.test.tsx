import { screen } from "@testing-library/react"

import { renderWithProviders } from "../test/render"
import { App } from "./App"

it("greets the user", () => {
  // Given the app, When it renders
  renderWithProviders(<App />)
  // Then the heading is shown
  expect(screen.getByRole("heading", { name: "Project ready!" })).toBeVisible()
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
