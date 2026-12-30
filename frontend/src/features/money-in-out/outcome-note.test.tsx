import { screen } from "@testing-library/react"

import { everyday } from "../../../test/mocks/handlers/accounts"
import { renderWithProviders } from "../../../test/render"
import { type Outcome, OutcomeNote } from "./outcome-note"

describe("the note of an answer", () => {
  it("has a line for each pair njord then made, though two read the same, and none of an earlier answer's", () => {
    // Given the note of an answer after which njord made two pairs with the same Accounts and days
    const pairedOn = (date: string) => ({
      out: { account: everyday, date },
      into: { account: { ...everyday, name: "Saver" }, date },
    })
    const twins = [pairedOn("2026-12-01"), pairedOn("2026-12-01")]
    const outcome: Outcome = {
      ...pairedOn("2026-12-09"),
      verdict: "Not a transfer",
      thenPaired: twins,
    }
    const { rerender } = renderWithProviders(<OutcomeNote outcome={outcome} />)
    const lines = () => screen.queryAllByText(/^That left only one match/)
    expect(lines()).toHaveLength(2)

    // When it is the note of another answer, after which njord made one pair
    rerender(
      <OutcomeNote
        outcome={{ ...outcome, thenPaired: [pairedOn("2026-12-05")] }}
      />
    )

    // Then it has that one's line alone
    expect(lines()).toHaveLength(1)
  })
})
