import { handleMonthTransactions } from "@/api/generated/msw.gen"

import { transaction } from "../test/mocks/handlers/money-in-out"
import { expectToScroll } from "./support/layout"
import { expect, test } from "./support/network"

test("the app opens on the workspace's Money in & out screen", async ({
  page,
}) => {
  // Given the app, When the user opens it
  await page.goto("/")
  // Then the workspace sidebar links Money in & out and Imports and lists the user's Accounts,
  // and the Money in & out screen is shown
  const sidebar = page.getByRole("navigation", { name: "Workspace" })
  await expect(
    sidebar.getByRole("link", { name: "Money in & out" })
  ).toHaveAttribute("aria-current", "page")
  await expect(sidebar.getByRole("link", { name: "Imports" })).toBeVisible()
  await expect(sidebar.getByText("Everyday")).toBeVisible()
  await expect(
    page.getByRole("heading", { level: 1, name: "Money in & out" })
  ).toBeVisible()
  await expect(page).toHaveURL(/\/$/)

  // And the Imports link opens the Imports screen
  await sidebar.getByRole("link", { name: "Imports" }).click()
  await expect(
    page.getByRole("heading", { level: 1, name: "Imports" })
  ).toBeVisible()
})

test("the sidebar stays beside a long page as it scrolls, as tall as the window", async ({
  page,
  network,
}) => {
  // Given a month of 40 transactions, a page longer than the window
  network.use(
    handleMonthTransactions({
      body: Array.from({ length: 40 }, (_, i) =>
        transaction(100 + i, "2026-12-09", `Groceries ${40 - i}`, -1_000 - i)
      ),
    })
  )
  await page.goto("/")
  const lastRow = page.getByRole("row", { name: /Groceries 1 / })
  await expect(lastRow).toBeAttached()
  await expectToScroll(page)

  // When the user scrolls to its end
  await page.keyboard.press("End")
  await expect(lastRow).toBeInViewport()

  // Then the sidebar's name, screens and Accounts are still in view
  const sidebar = page.getByRole("navigation", { name: "Workspace" })
  await expect(page.getByText("njord", { exact: true })).toBeInViewport({
    ratio: 1,
  })
  await expect(sidebar.getByRole("link", { name: "Imports" })).toBeInViewport({
    ratio: 1,
  })
  await expect(sidebar.getByText("Everyday")).toBeInViewport({ ratio: 1 })
  // And its background runs from the window's top to its bottom
  // eslint-disable-next-line playwright/no-restricted-locators -- The box with the background has no role, label or text of its own.
  const box = await page.getByTestId("sidebar").boundingBox()
  expect(Math.abs(box!.y)).toBeLessThanOrEqual(1)
  expect(
    Math.abs(box!.height - page.viewportSize()!.height)
  ).toBeLessThanOrEqual(1)
})

test("the design page is still reachable on its own route", async ({
  page,
}) => {
  // Given the app, When the user opens /design
  await page.goto("/design")
  // Then the design system is shown
  await expect(
    page.getByRole("heading", { level: 1, name: "njord design system" })
  ).toBeVisible()
})

test("the workspace is headed by njord's rune beside its name, in the name's own colour in light and dark mode", async ({
  page,
}) => {
  // Given the workspace in light mode
  await page.goto("/")
  await expect(page.locator("html")).toHaveClass(/light/)
  const name = page.getByText("njord", { exact: true })
  // eslint-disable-next-line playwright/no-restricted-locators -- The rune is hidden from the accessibility tree, so no role, label or text finds it.
  const rune = name.getByTestId("rune")
  const colours = async () => ({
    rune: await rune.evaluate((shape) => getComputedStyle(shape).fill),
    name: await name.evaluate((text) => getComputedStyle(text).color),
  })

  // When the rune is looked for
  await expect(rune).toBeVisible()
  const light = await colours()
  const [shape, wordmark] = await Promise.all([
    rune.boundingBox(),
    name.boundingBox(),
  ])

  // Then it has the name's colour
  expect(light.rune).toBe(light.name)
  // And it is in the window's top-left corner, at the start of the name's own line
  const middle = (box: { y: number; height: number }) => box.y + box.height / 2
  expect(shape!.x + shape!.width).toBeLessThan(100)
  expect(shape!.y + shape!.height).toBeLessThan(100)
  expect(Math.abs(shape!.x - wordmark!.x)).toBeLessThanOrEqual(1)
  expect(wordmark!.width).toBeGreaterThan(shape!.width + 20)
  expect(Math.abs(middle(shape!) - middle(wordmark!))).toBeLessThanOrEqual(1)
  expect(wordmark!.height).toBeLessThan(shape!.height * 1.5)

  // When the user turns dark mode on
  await page.keyboard.press("d")
  await expect(page.locator("html")).toHaveClass(/dark/)

  // Then the rune has followed the name to its other colour
  const dark = await colours()
  expect(dark.rune).toBe(dark.name)
  expect(dark.rune).not.toBe(light.rune)
})

test("the rune beside njord's name is drawn whole", async ({ page }) => {
  // Given a point on each of the rune's ten strokes that no other stroke covers, and one between them
  const strokes = [
    [512, 56],
    [252, 200],
    [284, 396],
    [248, 408],
    [284, 632],
    [256, 824],
    [776, 408],
    [444, 164],
    [548, 792],
    [548, 880],
  ]
  const between = [400, 900]

  // When the app shows its name
  await page.goto("/")
  // eslint-disable-next-line playwright/no-restricted-locators -- The rune is hidden from the accessibility tree, so no role, label or text finds it.
  const rune = page.getByText("njord", { exact: true }).getByTestId("rune")
  const drawn = await rune.evaluate(
    (shape, points) =>
      points.map(([x, y]) =>
        Array.from(shape.children).some((part) =>
          (part as SVGPathElement).isPointInFill(new DOMPoint(x, y))
        )
      ),
    [...strokes, between]
  )

  // Then every stroke is painted, and what lies between them is not
  expect(drawn).toEqual([...strokes.map(() => true), false])
})

test("the page is titled njord, with njord's logo as its icon", async ({
  page,
}) => {
  // Given the app, When the user opens it
  await page.goto("/")

  // Then its tab says njord
  await expect(page).toHaveTitle("njord")
  // And the icon it names is a picture that loads, with the gold rune on the logo's dark blue
  const { middle, side } = await page.evaluate(async () => {
    const icon = new Image()
    icon.src = document.querySelector<HTMLLinkElement>("link[rel=icon]")!.href
    await icon.decode()
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 64
    const context = canvas.getContext("2d")!
    context.drawImage(icon, 0, 0, 64, 64)
    const at = (x: number, y: number) => {
      const [red, , blue, alpha] = context.getImageData(x, y, 1, 1).data
      return { goldness: red - blue, alpha }
    }
    return { middle: at(32, 32), side: at(4, 16) }
  })
  expect(middle.goldness).toBeGreaterThan(40)
  expect(side.goldness).toBeLessThan(-10)
  expect(side.alpha).toBe(255)
})
