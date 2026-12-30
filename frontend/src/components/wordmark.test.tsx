import { screen } from "@testing-library/react"

import { renderWithProviders } from "../../test/render"
import { Wordmark } from "./wordmark"

describe("Wordmark", () => {
  it("shows the rune in the text's colour beside the name, and leaves it out for a screen reader", () => {
    // Given nothing but the wordmark
    // When it renders
    renderWithProviders(<Wordmark />)

    // Then the name is there once, and the rune beside it takes the text's colour
    expect(screen.getByText("njord")).toBeVisible()
    // eslint-disable-next-line testing-library/no-test-id-queries -- The rune is hidden from the accessibility tree, so no role, label or text finds it.
    const rune = screen.getByTestId("rune")
    expect(rune).toHaveAttribute("fill", "currentColor")
    // And no image is announced
    expect(rune).toHaveAttribute("aria-hidden", "true")
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })
})
