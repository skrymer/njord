import {
  choose,
  cspViolations,
  expect,
  failureWindow,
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

  // And its title tells it from the main window's, in the dock and the window switcher
  const titles = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => window.getTitle())
  )
  expect(titles.sort()).toEqual(["njord", "njord: Design page"])

  // When it is chosen again, with each time its window is brought forward noted
  await app.evaluate(({ app, BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().endsWith("/design")
    )!
    const focus = window.focus.bind(window)
    window.focus = () => {
      focus()
      app.setName("brought forward")
    }
  })
  await choose(app, "design-page")

  // Then its window is brought forward
  expect(await app.evaluate(({ app }) => app.getName())).toBe("brought forward")
  // And no second one opens, and nothing violated the shell's Content Security Policy
  expect(await open()).toBe(2)
  expect(violations).toEqual([])

  // When the main window closes
  const closed = app.waitForEvent("close")
  await main.close()

  // Then the design page's window closed with it, so the app has quit
  await closed
})

test("Settings ▸ Design page opens nothing where njord's settings can't be read, since it can't serve the page then", async ({
  launch,
}) => {
  // Given an app whose port isn't one, so it stops at its settings
  const app = await launch({ env: { DESKTOP_BACKEND_PORT: "none" } })
  await failureWindow(app)

  // When Settings ▸ Design page is chosen
  await choose(app, "design-page")

  // Then the failure window is still the only one
  const urls = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => window.webContents.getURL())
  )
  expect(urls).toEqual(["app://failure/"])
})
