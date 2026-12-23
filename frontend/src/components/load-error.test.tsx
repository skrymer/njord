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
})
