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

  // When it is chosen again, with its window's next showing noted, and whether it was restored, which undoes its being maximized
  await app.evaluate(({ app, BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().endsWith("/design")
    )!
    let shown = "shown anew"
    window.restore = () => {
      shown = "shown restored"
    }
    window.once("show", () => app.setName(shown))
  })
  await choose(app, "design-page")

  // Then its window is shown anew, which GNOME on Wayland puts in front, where it refuses one that asks for the focus
  await expect
    .poll(() => app.evaluate(({ app }) => app.getName()))
    .toBe("shown anew")
  // And no second one opens, and nothing violated the shell's Content Security Policy
  expect(await open()).toBe(2)
  expect(violations).toEqual([])

  // When the main window closes
  const closed = app.waitForEvent("close")
  await main.close()

  // Then the design page's window closed with it, so the app has quit
  await closed
})

test("Settings ▸ Design page brings back the design page's window where it is minimized", async ({
  app,
}) => {
  // Given the design page's window, minimized until it is restored, as a window manager has it, which a virtual display lacks
  await mainWindow(app)
  await choose(app, "design-page")
  await windowAt(app, "app://app/design")
  await app.evaluate(({ app, BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().endsWith("/design")
    )!
    let minimized = true
    window.isMinimized = () => minimized
    window.restore = () => {
      minimized = false
    }
    window.once("show", () =>
      app.setName(minimized ? "shown minimized" : "shown restored")
    )
  })

  // When Settings ▸ Design page is chosen
  await choose(app, "design-page")

  // Then its window is restored by the time it is shown
  await expect
    .poll(() => app.evaluate(({ app }) => app.getName()))
    .toBe("shown restored")
})

test("Settings ▸ Design page chosen twice at once shows its window no sooner than its page is painted", async ({
  app,
}) => {
  // Given the main window
  await mainWindow(app)

  // When Settings ▸ Design page is chosen, and again before its page can load
  const shown = await app.evaluate(({ BrowserWindow, Menu }) => {
    const item = Menu.getApplicationMenu()!.getMenuItemById("design-page")!
    item.click()
    item.click()
    return BrowserWindow.getAllWindows().filter((each) => each.isVisible())
      .length
  })

  // Then its window waits for the page, so the main one shows alone
  expect(shown).toBe(1)
  // And it shows once the page is painted
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().map((window) => window.isVisible())
      )
    )
    .toEqual([true, true])
})

test("Settings ▸ Design page opens nothing where njord's settings can't be read, since it has no page to show", async ({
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
