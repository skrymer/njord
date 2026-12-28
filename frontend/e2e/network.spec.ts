import { expect, mockNetwork, test } from "./support/network"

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

test("a test can end while its page still loads files", async ({
  browser,
  baseURL,
  page,
}) => {
  // Given another page, on the same mocked network, that has asked for many files at once
  const context = await browser.newContext({ baseURL })
  const { close } = await mockNetwork(context)
  const ended = await context.newPage()
  await ended.goto("/design")
  await ended.evaluate(() => {
    for (let n = 0; n < 200; n++) void fetch(`/favicon.svg?n=${n}`)
  })

  // When the network and the page close without waiting for them, as they do when a test ends
  await close()
  await context.close()

  // Then the files left over fail nothing, and the next page loads
  await page.goto("/design")
  await expect(
    page.getByRole("heading", { level: 1, name: "njord design system" })
  ).toBeVisible()
})

test("closing the network names the API request that no handler answered", async ({
  browser,
  baseURL,
}) => {
  // Given a page of its own, on the same mocked network
  const context = await browser.newContext({ baseURL })
  const { close } = await mockNetwork(context)
  const page = await context.newPage()
  await page.goto("/design")

  // When it sends a request that no handler answers
  await page.evaluate(() => fetch("/api/budgets", { method: "POST" }))

  // Then closing the network fails, with the request's method and path
  await expect(close()).rejects.toThrow("POST /api/budgets")
  await context.close()
})

test.fail(
  "an API request that no handler answers fails its test",
  async ({ page }) => {
    // Given a page on the network every mocked spec shares
    await page.goto("/design")

    // When it sends a request that no handler answers
    const status = await page.evaluate(async () => {
      const response = await fetch("/api/budgets", { method: "POST" })
      return response.status
    })

    // Then it is refused, and the test fails as it ends, which test.fail expects
    expect(status).toBe(501)
  }
)
