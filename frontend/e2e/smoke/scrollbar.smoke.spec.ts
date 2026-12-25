import { expect, test } from "@playwright/test"

test("a page longer than its window shows its scrollbar, which takes its share of the width", async ({
  page,
}) => {
  // Given a window too low for Money in & out
  await page.setViewportSize({ width: 1024, height: 400 })

  // When the user opens it
  await page.goto("/")

  // Then the scrollbar leaves the page less than the window's width
  await expect
    .poll(() =>
      page.evaluate(
        () => window.innerWidth - document.documentElement.clientWidth
      )
    )
    .toBeGreaterThan(0)
})
