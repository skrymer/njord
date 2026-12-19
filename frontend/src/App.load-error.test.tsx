import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { App } from "./App"
import { renderWithProviders } from "../test/render"

// The screen's own file fails to load, as a stale or corrupted build's would. A module mock, since
// no network call stands behind a dynamic import for MSW to answer.
vi.mock("@/pages/design-page", () => {
  throw new Error("Failed to fetch dynamically imported module")
})

describe("a screen that fails to load", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("says so and offers a reload instead of a blank window", async () => {
    // Given the design page, whose file won't load
    vi.spyOn(console, "error").mockImplementation(() => {})
    window.history.pushState({}, "", "/design")

    // When the app opens on it
    renderWithProviders(<App />)

    // Then it says the screen couldn't load, with a way to try again
    expect(
      await screen.findByRole("alert", {
        name: "njord couldn't load this screen",
      })
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Reload" })).toBeVisible()
  })

  it("reloads the window when the user asks", async () => {
    // Given the load-error screen, with the window's reload stubbed (jsdom implements none)
    vi.spyOn(console, "error").mockImplementation(() => {})
    const reload = vi.fn()
    window.history.pushState({}, "", "/design")
    vi.stubGlobal("location", { ...window.location, reload })
    const user = userEvent.setup()
    renderWithProviders(<App />)

    // When the user clicks Reload
    await user.click(await screen.findByRole("button", { name: "Reload" }))

    // Then the window reloads once
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
