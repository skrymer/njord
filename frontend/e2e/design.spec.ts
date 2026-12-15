import { expect, test } from "./support/network"

test("a type-scale step on a card sets the card's text size", async ({
  page,
}) => {
  // Given the design page
  await page.goto("/design")
  // When the hairline rule's example card, which takes the caption step, renders
  const rule = page
    .getByRole("heading", { name: "Separate with hairlines, not shadows." })
    .locator("xpath=..")
  // Then its text is caption-sized, not the card's base size
  await expect(rule.getByText("Money in").first()).toHaveCSS(
    "font-size",
    "12px"
  )
})
