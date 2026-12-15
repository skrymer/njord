import { screen } from "@testing-library/react"

import { App } from "./App"
import { renderWithProviders } from "../test/render"

// The screen's own file fails to load, as a stale or corrupted build's would. A module mock, since
// no network call stands behind a dynamic import for MSW to answer.
vi.mock("@/pages/design-page", () => {
  throw new Error("Failed to fetch dynamically imported module")
})

describe("a screen that fails to load", () => {
  it("says so and offers a reload instead of a blank window", async () => {
    // Given the screen at / whose file won't load
    vi.spyOn(console, "error").mockImplementation(() => {})

    // When the app opens
    renderWithProviders(<App />)

    // Then it says the screen couldn't load, with a way to try again
    expect(
      await screen.findByRole("alert", {
        name: "njord couldn't load this screen",
      })
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Reload" })).toBeVisible()
  })
})
