import { render, screen } from "@testing-library/react"
import { App } from "./App"

it("greets the user", () => {
  // Given the app, When it renders
  render(<App />)
  // Then the heading is shown
  expect(screen.getByRole("heading", { name: "Project ready!" })).toBeVisible()
})

it("shows the design system at /design, section by section", () => {
  // Given the app opened at /design
  window.history.pushState({}, "", "/design")
  // When it renders
  render(<App />)
  // Then the design page is shown with each of its sections
  expect(
    screen.getByRole("heading", { level: 1, name: "njord design system" })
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
