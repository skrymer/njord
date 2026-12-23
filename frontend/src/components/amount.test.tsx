import { screen } from "@testing-library/react"

import { Amount } from "@/components/amount"

import { renderWithProviders } from "../../test/render"

describe("Amount", () => {
  it("shows a zero as 0.00 with no sign, whatever its direction", () => {
    // Given nothing moved in, out or between the user's own Accounts
    // When an Amount shows each
    renderWithProviders(
      <ul>
        <li aria-label="in">
          <Amount cents={0} direction="in" />
        </li>
        <li aria-label="out">
          <Amount cents={0} direction="out" />
        </li>
        <li aria-label="transfer">
          <Amount cents={0} direction="transfer" />
        </li>
      </ul>
    )

    // Then each reads 0.00 and nothing else
    for (const direction of ["in", "out", "transfer"]) {
      expect(
        screen.getByRole("listitem", { name: direction })
      ).toHaveTextContent(/^0\.00$/)
    }
  })

  it("shows a Transfer with no sign, since it is neither in nor out", () => {
    // Given 1,500.00 moved between the user's own Accounts
    // When an Amount shows it
    renderWithProviders(<Amount cents={150_000} direction="transfer" />)

    // Then it reads the figure alone
    expect(screen.getByText(/1,500\.00/)).toHaveTextContent(/^1,500\.00$/)
  })
})
