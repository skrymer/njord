import {
  choose,
  cspViolations,
  expect,
  mainWindow,
  test,
  windowAt,
} from "./support/app.ts"

test("Settings ▸ Design page opens the design page in one window of its own, which closes with the main window", async ({
  app,
}) => {
  // Given the main window
  const main = await mainWindow(app)
  const violations = cspViolations(app)
  const open = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)

  // When Settings ▸ Design page is chosen
  await choose(app, "design-page")

  // Then the design page shows, in a window beside the main one
  const design = await windowAt(app, "app://app/design")
  await expect(
    design.getByRole("heading", { name: "njord design system" })
  ).toBeVisible()
  expect(main.url()).toBe("app://app/")
  expect(await open()).toBe(2)

  // When it is chosen again
  await choose(app, "design-page")

  // Then no second one opens, and nothing violated the shell's Content Security Policy
  expect(await open()).toBe(2)
  expect(violations).toEqual([])

  // When the main window closes
  const closed = app.waitForEvent("close")
  await main.close()

  // Then the design page's window closed with it, so the app has quit
  await closed
})
