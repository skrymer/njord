import { expect, test } from "./support/network"

test("a page loads although the browser's own network drops out", async ({
  context,
  page,
}) => {
  // Given a browser whose network is down, as it is for a moment when a Docker container starts
  await context.setOffline(true)

  // When the user opens the design page
  await page.goto("/design")

  // Then it shows, with nothing of it lost on the way
  await expect(
    page.getByRole("heading", { level: 1, name: "njord design system" })
  ).toBeVisible()
})
