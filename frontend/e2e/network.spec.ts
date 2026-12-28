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

test("a test can end while its page still loads files", async ({ page }) => {
  // Given a page
  await page.goto("/design")

  // When it asks for many files at once, and the test ends without waiting for them
  const asked = await page.evaluate(() => {
    const files = Array.from({ length: 200 }, (_, n) => `/favicon.svg?n=${n}`)
    files.forEach((file) => void fetch(file))
    return files.length
  })

  // Then nothing fails: the files left over when the fixture closes are dropped
  expect(asked).toBe(200)
})
