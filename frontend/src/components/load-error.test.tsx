import { screen } from "@testing-library/react"

import { LoadError } from "@/components/load-error"

import { renderWithProviders } from "../../test/render"

describe("LoadError", () => {
  it("says the backend didn't answer when its refusal's detail isn't text", () => {
    // Given a refusal whose detail is a number, not a reason
    const error = { status: 400, detail: 42 }

    // When the banner shows it
    renderWithProviders(
      <LoadError
        title="Savings wasn't created"
        error={error}
        onRetry={() => {}}
      />
    )

    // Then it gives its own reason, not the number
    const banner = screen.getByRole("alert", { name: "Savings wasn't created" })
    expect(banner).toHaveTextContent("njord's backend didn't answer")
    expect(banner).not.toHaveTextContent("42")
  })

  it("says the backend didn't answer when the desktop shell couldn't reach it, not the network's error", () => {
    // Given the desktop shell's 502 for a call it couldn't pass to the backend
    const error = {
      title: "Bad Gateway",
      status: 502,
      detail:
        "The app couldn't pass the request to its backend: net::ERR_CONNECTION_REFUSED",
    }

    // When the banner shows it
    renderWithProviders(
      <LoadError
        title="Savings wasn't created"
        error={error}
        onRetry={() => {}}
      />
    )

    // Then it says so in njord's own words, and what to do
    const banner = screen.getByRole("alert", { name: "Savings wasn't created" })
    expect(banner).toHaveTextContent("njord's backend didn't answer")
    expect(banner).not.toHaveTextContent("net::")
  })
})
