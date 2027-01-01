import type { ElectronApplication, Page } from "@playwright/test"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { request } from "node:http"
import { connect, createServer, type Socket } from "node:net"
import { join } from "node:path"
import { BACKEND_PORT } from "../src/main/port.ts"
import { bootJarIn } from "../src/main/settings.ts"
import { mainWindowSize } from "../src/main/windows.ts"
import { alive } from "./support/alive.ts"
import {
  choose,
  command,
  cspViolations,
  dirsIn,
  expect,
  failureWindow,
  mainWindow,
  release,
  root,
  subject,
  test,
  windowAt,
} from "./support/app.ts"
import {
  generatedKey,
  INITIALIZE,
  MCP_URL,
  mcp,
  mcpHeaders,
  openedSession,
} from "./support/mcp.ts"

/**
 * The tests that need a loopback port something else holds: `heldPort`, a server's, listening for
 * the test and closed after it, passed or failed.
 */
const withHeldPort = test.extend<{ heldPort: number }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from its destructured first argument.
  heldPort: async ({}, use) => {
    // A caller is hung up on, or its open connection would keep the server from closing.
    const holder = createServer((caller) => caller.destroy())
    await new Promise<void>((resolve) => holder.listen(0, "127.0.0.1", resolve))
    await use((holder.address() as { port: number }).port)
    await new Promise((resolve) => holder.close(resolve))
  },
})

/**
 * The tests that need a loopback port an outgoing connection holds, with nothing listening on it:
 * `connection`, its port and how the other end ends it, ended after the test, passed or failed.
 */
const withConnection = test.extend<{
  connection: { port: number; end: () => void }
}>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from its destructured first argument.
  connection: async ({}, use) => {
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const accepted = new Promise<Socket>((resolve) =>
      server.once("connection", resolve)
    )
    const { port } = server.address() as { port: number }
    const client = connect(port, "127.0.0.1")
    const peer = await accepted
    await use({ port: client.localPort!, end: () => peer.end() })
    peer.end()
    await new Promise((resolve) => server.close(resolve))
  },
})

/** The shell's log in [dirs], once it says the app waits for [port]. */
async function waitingForPort(
  dirs: { logDir: string },
  port: number
): Promise<string> {
  const log = join(dirs.logDir, "desktop.log")
  await expect
    .poll(() => (existsSync(log) ? readFileSync(log, "utf8") : ""))
    .toContain(`Waiting for port ${port}`)
  return log
}

/** A loopback port free a moment ago. */
async function freePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as { port: number }
  await new Promise((resolve) => server.close(resolve))
  return port
}

/** The pid of the JVM running the backend on [dataDir], if any. */
function backendPid(dataDir: string): number | undefined {
  const line = execFileSync("ps", ["-ax", "-o", "pid=,command="], {
    encoding: "utf8",
  })
    .split("\n")
    .find(
      (row) => row.includes("java") && row.includes(`--app.data-dir=${dataDir}`)
    )
  return line ? Number(line.trim().split(/\s+/)[0]) : undefined
}

const onlyPackaged = (why: string) =>
  test.skip(!subject.packaged || process.platform !== "linux", why)
const onlyLinux = (why: string) => test.skip(process.platform !== "linux", why)

/** The packaged app's resources, in a test only a packaged app runs. */
function resources(): string {
  if (!subject.packaged) throw new Error("the app under test isn't packaged")
  return subject.resources
}

/**
 * A copy of the backend's folder in [dir], to make go missing without touching the app: the
 * packaged app's extracted jar with its libraries, less the cache, which a named jar runs without;
 * or the boot jar, unpackaged.
 */
function backendCopy(dir: string): string {
  const copy = join(dir, "backend")
  if (subject.packaged)
    cpSync(join(subject.resources, "backend"), copy, {
      recursive: true,
      filter: (path) => !path.endsWith("app.aot"),
    })
  else {
    const libs = join(root, "..", "backend", "build", "libs")
    mkdirSync(copy)
    copyFileSync(
      join(libs, bootJarIn(readdirSync(libs))!),
      join(copy, "app.jar")
    )
  }
  return copy
}

/**
 * What the SPA's page in [page] does with two injected style elements, as Radix and other libraries
 * inject one: the page's nonce, and whether the element carrying it applied and the bare one did.
 */
const injectedStyles = (page: Page) =>
  page.evaluate(() => {
    const nonce =
      document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')
        ?.nonce ?? ""
    const inject = (rule: string, withNonce: boolean) => {
      const style = document.createElement("style")
      if (withNonce) style.setAttribute("nonce", nonce)
      style.textContent = rule
      document.head.append(style)
    }
    inject("#root { --with-nonce: applied }", true)
    inject("#root { --bare: applied }", false)
    const root = getComputedStyle(document.getElementById("root")!)
    return {
      nonce,
      withNonce: root.getPropertyValue("--with-nonce").trim(),
      bare: root.getPropertyValue("--bare").trim(),
    }
  })

/** Where the rune and its ring end in njord's splash image, as a share of its height. */
const RUNE_BOTTOM = 0.775

/**
 * What the splash in [page] shows, once its text is there: the window's size, its image's own and how
 * it is fitted to the window, the text, the lines it takes, how far down it starts as a share of the
 * height, and whether it lies wholly in the window.
 */
const splashLayout = async (page: Page) => {
  await page.locator("p").waitFor()
  return page.evaluate(async () => {
    const page = getComputedStyle(document.documentElement)
    const image = new Image()
    image.src = page.backgroundImage.replace(/^url\("(.*)"\)$/, "$1")
    await image.decode().catch(() => undefined)
    const range = document.createRange()
    range.selectNodeContents(document.querySelector("p")!)
    const text = range.getBoundingClientRect()
    return {
      window: [innerWidth, innerHeight],
      image: [image.naturalWidth, image.naturalHeight] as [number, number],
      fit: [
        page.backgroundSize,
        page.backgroundPosition,
        page.backgroundRepeat,
      ],
      words: range.toString(),
      lines: range.getClientRects().length,
      textTop: text.top / innerHeight,
      inside:
        text.left >= 0 &&
        text.right <= innerWidth &&
        text.bottom <= innerHeight,
    }
  })
}

/**
 * The splash as [app] paints it: the window's own colour before its page, the red, green and blue at
 * its centre, where the rune is, and the lightest colour beside its text, on the text's own rows.
 */
const splashPaint = (app: ElectronApplication) =>
  app.evaluate(async ({ BrowserWindow }) => {
    const splash = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().startsWith("data:")
    )!
    const shot = await splash.webContents.capturePage()
    const { width, height } = shot.getSize()
    const bitmap = shot.toBitmap()
    const at = (x: number, y: number) => {
      const i = (Math.round(y) * width + Math.round(x)) * 4
      return [bitmap[i + 2]!, bitmap[i + 1]!, bitmap[i]!]
    }
    const beside = Array.from({ length: 100 }, (_, i) => i / 100)
      .filter((x) => x < 0.2 || x > 0.8)
      .flatMap((x) => [0.9, 0.94, 0.98].map((y) => at(x * width, y * height)))
    const sum = (colour: number[]) => colour.reduce((a, b) => a + b, 0)
    return {
      before: splash.getBackgroundColor(),
      centre: at(width / 2, height / 2),
      beside: beside.reduce((a, b) => (sum(b) > sum(a) ? b : a)),
    }
  })

/** The contrast between two colours, as WCAG 2 measures it. */
function contrast(one: number[], other: number[]): number {
  const luminance = (colour: number[]) => {
    const [r, g, b] = colour.map((value) => {
      const c = value / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [light, dark] = [luminance(one), luminance(other)].sort(
    (a, b) => b - a
  ) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

/** The backend's health, as the renderer of [page] gets it through /api. */
const health = (page: Page) =>
  page.evaluate(() =>
    fetch("/api/actuator/health").then((response) => response.json())
  )

test("the app starts its backend behind a splash, talks to it through app://, and stops it on quit", async ({
  dirs,
  app,
}) => {
  // Given a data folder of its own, and the app launched
  const violations = cspViolations(app)

  // When the first window shows, and then the main one
  const splash = await app.firstWindow()
  const firstUrl = splash.url()
  const page = await mainWindow(app)

  // Then the splash came first, and the SPA renders from app://, opening on the Money in & out screen
  expect(firstUrl).toMatch(/^data:text\/html/)
  await expect(
    page.getByRole("heading", { level: 1, name: "Money in & out" })
  ).toBeVisible()
  // And nothing the windows did on the way violated the shell's Content Security Policy
  expect(violations).toEqual([])

  // When the renderer calls the backend's health check through /api, and reads window.desktop
  const answer = await health(page)
  const desktop = await page.evaluate(
    () => (window as unknown as { desktop?: { version: string } }).desktop
  )
  const userData = await app.evaluate(({ app }) => app.getPath("userData"))

  // Then the backend answers UP, the preload gave the version, Electron keeps its user data in the test's folder, the data is in the data folder, and the backend logs to its file
  expect(answer.status).toBe("UP")
  expect(desktop?.version).toMatch(/^\d+\.\d+\.\d+/)
  expect(userData).toBe(dirs.userDataDir)
  expect(existsSync(join(dirs.dataDir, "postgres", "data", "PG_VERSION"))).toBe(
    true
  )
  expect(readFileSync(join(dirs.logDir, "backend.log"), "utf8")).toMatch(
    /Started \w+ in/
  )
  const pid = backendPid(dirs.dataDir)
  expect(pid).toBeDefined()

  // When a style element carrying the page's nonce is injected, as Radix injects its own, and a bare one, then again after a reload
  const loaded = await injectedStyles(page)
  await page.reload()
  await expect(page.locator("#root")).not.toBeEmpty()
  const reloaded = await injectedStyles(page)

  // Then each load names a fresh nonce, the element carrying it applies, and the bare one is blocked by the page's style-src, one violation each
  expect(loaded.nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/)
  expect(reloaded.nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/)
  expect(reloaded.nonce).not.toBe(loaded.nonce)
  expect(
    [loaded, reloaded].map(({ withNonce, bare }) => [withNonce, bare])
  ).toEqual([
    ["applied", ""],
    ["applied", ""],
  ])
  await expect.poll(() => violations.length).toBeGreaterThanOrEqual(2)
  expect(violations).toHaveLength(2)
  for (const violation of violations)
    expect(violation).toMatch(/style-src 'self' 'nonce-/)

  // When the app is launched a second time, as the same user
  const again = await command(dirs)
  const second = spawn(again.executable, again.args, {
    env: { ...process.env, ...again.env },
    stdio: "ignore",
  })
  const code = await new Promise((resolve) => second.once("exit", resolve))

  // Then the second exits at once, the first focuses its window, and one backend still runs
  expect(code).toBe(0)
  await expect
    .poll(() => readFileSync(join(dirs.logDir, "desktop.log"), "utf8"))
    .toContain("A second launch focused the running window")
  expect(backendPid(dirs.dataDir)).toBe(pid)

  // When the app quits
  await app.close()

  // Then no Java process is left running
  await expect.poll(() => alive(pid!), { timeout: 20_000 }).toBe(false)
})

test("the styles the SPA's components inject apply in the built app: the design page's chart colours and the import dialog's, with no policy violation", async ({
  app,
}) => {
  // Given the app launched, its main window on the Money in & out screen
  const violations = cspViolations(app)
  const page = await mainWindow(app)
  await expect(
    page.getByRole("heading", { level: 1, name: "Money in & out" })
  ).toBeVisible()

  // When the import dialog and its Account select open, and then the design page shows its charts
  await page.getByRole("button", { name: "Import CSV" }).click()
  await page
    .getByRole("dialog", { name: "Import CSV" })
    .getByRole("combobox", { name: "Account" })
    .click()
  await expect(page.getByRole("option", { name: "New account…" })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await page.goto("app://app/design")
  const chart = page.locator("[data-chart]").first()
  await expect(chart).toBeVisible()

  // Then the chart has its colours, which its container sets, and no window reported a violation
  await expect
    .poll(() =>
      chart.evaluate((element) =>
        getComputedStyle(element).getPropertyValue("--color-moneyIn")
      )
    )
    .not.toBe("")
  expect(violations).toEqual([])
})

test("the SPA sets off no policy violation the console doesn't show, such as a library's caught try at generating code", async ({
  app,
}) => {
  // Given the main window, loaded again with its policy violations listened for from the start
  const page = await mainWindow(app)
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    document.addEventListener("securitypolicyviolation", (violation) =>
      seen.push(`${violation.effectiveDirective} ${violation.blockedURI}`)
    )
  })
  const violations = () =>
    page.evaluate(() => (window as unknown as { seen: string[] }).seen)
  await page.reload()

  // When the import dialog opens, whose forms a schema checks
  await page.getByRole("button", { name: "Import CSV" }).click()
  await expect(page.getByRole("dialog", { name: "Import CSV" })).toBeVisible()

  // Then none was reported
  expect(await violations()).toEqual([])
})

withHeldPort(
  "a port something else holds shows the failure window naming it, and Quit exits with no Java started",
  async ({ dirs, launch, heldPort: port }) => {
    // Given a server holding a loopback port, and the app set to that port
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })

    // When the failure window shows
    const page = await failureWindow(app)

    // Then it names the port, and how to change it
    await expect(page.locator("#reason")).toContainText(
      `Port ${port} on 127.0.0.1 is taken`
    )
    await expect(page.locator("#hint")).toContainText("DESKTOP_BACKEND_PORT")

    // When Quit is clicked
    const closed = app.waitForEvent("close")
    await page.getByRole("button", { name: "Quit" }).click()
    await closed

    // Then the app has exited, and no backend was ever started
    expect(backendPid(dirs.dataDir)).toBeUndefined()
  }
)

withConnection(
  "a port an outgoing connection holds is waited for behind the splash, and the app starts once it ends",
  async ({ dirs, launch, connection: { port, end } }) => {
    // Given a connection holding a loopback port, and the app set to that port, waiting for it behind its splash
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    await waitingForPort(dirs, port)
    await windowAt(app, "data:")

    // When the connection ends within the wait
    end()

    // Then the main window opens, its backend healthy
    await mainWindow(app)
  }
)

withConnection(
  "a port an outgoing connection keeps shows the failure window saying so, and Restart starts the app once it ends",
  async ({ launch, connection: { port, end } }) => {
    // Given a connection holding a loopback port, and the app set to that port
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })

    // When the wait for it is over
    const page = await failureWindow(app)

    // Then it names the connection and the port, and no program to stop
    await expect(page.locator("#reason")).toContainText(
      `connection on this machine holds port ${port} on 127.0.0.1`
    )
    await expect(page.locator("#hint")).not.toContainText("Stop the program")

    // When the connection ends, and Restart is clicked
    end()
    await page.getByRole("button", { name: "Restart" }).click()

    // Then the main window opens
    await mainWindow(app)
  }
)

withConnection(
  "quitting while the app waits for a held port ends it, with no failure shown and no Java started",
  async ({ dirs, launch, connection: { port } }) => {
    // Given a connection holding a loopback port for good, and the app waiting for that port
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    const log = await waitingForPort(dirs, port)
    const pid = app.process().pid!

    // When the app quits
    await app.close()

    // Then it has exited, having shown no failure and started no backend
    await expect.poll(() => alive(pid)).toBe(false)
    expect(readFileSync(log, "utf8")).not.toContain("Failed:")
    expect(backendPid(dirs.dataDir)).toBeUndefined()
  }
)

withConnection(
  "the splash shows njord's image over its whole window with the text below the rune, and again on Restart",
  async ({ dirs, launch, connection: { port } }) => {
    // Given a connection holding a loopback port for good, and the app waiting for that port behind its splash
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    const violations = cspViolations(app)
    await waitingForPort(dirs, port)
    const splash = await windowAt(app, "data:")

    // When the splash is read, as laid out and as painted
    const layout = await splashLayout(splash)
    const paint = await splashPaint(app)
    const colour = await splash
      .locator("p")
      .evaluate((text) => getComputedStyle(text).color)

    // Then its image has the window's own proportions and fills it, so nothing is cut off or stretched
    const [width, height] = layout.image
    expect(layout.window).toEqual([630, 360])
    expect(layout.fit).toEqual(["contain", "50% 50%", "no-repeat"])
    expect(width / height).toBeCloseTo(630 / 360, 2)
    // And the gold rune is painted at its centre
    const [red, , blue] = paint.centre as [number, number, number]
    expect(red - blue).toBeGreaterThan(60)
    // And it says the app is starting, on one line below the rune, light enough to read on what is behind it
    expect(layout).toMatchObject({
      words: "Starting njord…",
      lines: 1,
      inside: true,
    })
    expect(layout.textTop).toBeGreaterThan(RUNE_BOTTOM)
    const text = colour.match(/\d+/g)!.map(Number)
    expect(contrast(text, paint.beside)).toBeGreaterThan(4.5)
    // And the window is dark before its page shows
    const before = paint.before.match(/\w\w/g)!.map((hex) => parseInt(hex, 16))
    expect(Math.max(...before)).toBeLessThan(80)

    // When the wait is over, and Restart is clicked on the failure window
    const failed = await failureWindow(app)
    await failed.getByRole("button", { name: "Restart" }).click()

    // Then the same splash shows, and no window violated the shell's Content Security Policy
    const again = await windowAt(app, "data:")
    expect(await splashLayout(again)).toEqual(layout)
    expect(violations).toEqual([])
  }
)

withConnection(
  "the splash's window shows only once its page is painted, so it never flashes white",
  async ({ launch, connection: { port } }) => {
    // Given the failure window with the API key window beside it, the port still held, and the next window's first
    // painted page watched for
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    const failed = await failureWindow(app)
    await choose(app, "api-key")
    await windowAt(app, "app://api-key/")
    await app.evaluate(({ app, BrowserWindow }) => {
      app.once("browser-window-created", (_event, splash) => {
        splash.once("ready-to-show", () => {
          const shownBefore = splash.isVisible()
          const anyBefore = BrowserWindow.getAllWindows().some((window) =>
            window.isVisible()
          )
          setImmediate(() =>
            app.emit("splash-painted", {
              shownBefore,
              anyBefore,
              shownAfter: splash.isVisible(),
              left: BrowserWindow.getAllWindows().length,
            })
          )
        })
      })
    })
    const painted = app.evaluate(
      ({ app }) =>
        new Promise((resolve) =>
          app.once("splash-painted" as "ready", resolve as () => void)
        )
    )

    // When Restart opens the splash
    await failed.getByRole("button", { name: "Restart" }).click()

    // Then its window was hidden until its page was painted, the failure window still on screen, and takes
    // its place and the API key window's from then on
    expect(await painted).toEqual({
      shownBefore: false,
      anyBefore: true,
      shownAfter: true,
      left: 1,
    })
  }
)

withConnection(
  "closing the failure window after Restart quits the app too, before the splash has taken its place",
  async ({ launch, connection: { port } }) => {
    // Given the failure window, the port still held
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    const failed = await failureWindow(app)
    const closed = app.waitForEvent("close")

    // When Restart is clicked, and the failure window closed as soon as the splash is made, not yet painted
    await app.evaluate(({ app, BrowserWindow }) => {
      const [failure] = BrowserWindow.getAllWindows()
      app.once("browser-window-created", () =>
        setImmediate(() => failure!.close())
      )
    })
    await failed.getByRole("button", { name: "Restart" }).click()

    // Then the app has quit, rather than going on to start
    await closed
  }
)

withConnection(
  "closing the splash quits the app, with the design page open beside it",
  async ({ dirs, launch, connection: { port } }) => {
    // Given the splash of an app waiting for its port, and the design page opened beside it
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    await waitingForPort(dirs, port)
    await windowAt(app, "data:")
    await choose(app, "design-page")
    await windowAt(app, "app://app/design")

    // When the user closes the splash, as its close button does and Playwright's page.close() doesn't
    const closed = app.waitForEvent("close")
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((window) => window.webContents.getURL().startsWith("data:"))!
        .close()
    )

    // Then the app has quit, rather than going on to start
    await closed
  }
)

test("njord's icon is on each window", async ({ app }) => {
  test.skip(
    process.env.XDG_SESSION_TYPE !== "x11" ||
      (!process.env.CI && Boolean(spawnSync("xprop", ["-version"]).error)),
    "a window's icon is read from an X server, with xprop, which CI must have"
  )
  // Given the main window, and the API key window opened from the menu
  await mainWindow(app)
  await choose(app, "api-key")
  await windowAt(app, "app://api-key/")

  // When the icon the X server holds for each is read
  const ids = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) =>
      window.getNativeWindowHandle().readUInt32LE()
    )
  )
  const icons = ids.map((id) =>
    execFileSync(
      "xprop",
      ["-id", `${id}`, "-len", "8000000", "-notype", "32c", "_NET_WM_ICON"],
      { encoding: "utf8", maxBuffer: 64 * 1024 ** 2 }
    )
  )

  // Then both windows have one, the gold rune at its centre
  expect(icons).toHaveLength(2)
  for (const icon of icons) {
    expect(icon.slice(0, 40)).toMatch(/^_NET_WM_ICON = \d+, \d+, /)
    const [width, height, ...pixels] = icon.match(/\d+/g)!.map(Number) as [
      number,
      number,
      ...number[],
    ]
    const centre = pixels[Math.floor(height / 2) * width + width / 2]!
    expect(((centre >> 16) & 255) - (centre & 255)).toBeGreaterThan(60)
  }
})

/**
 * Notes each showing of the windows [app] makes from now on, by its page, "new" where it shows before it
 * has one, and whether it asked to be maximized: the tests' virtual display has no window manager to do
 * it. Read with [showings].
 */
const noteShowings = (app: ElectronApplication) =>
  app.evaluate(({ app }) => {
    const notes: string[] = []
    Object.assign(globalThis, { showings: notes })
    app.on("browser-window-created", (_event, next) => {
      const note = (how: string) => {
        const url = next.webContents.getURL() || "new"
        notes.push(`${url.startsWith("data:") ? "splash" : url} ${how}`)
      }
      const maximize = next.maximize.bind(next)
      let maximizing = false
      next.maximize = () => {
        note("maximized")
        maximizing = true
        maximize()
        maximizing = false
      }
      next.on("show", () => {
        if (!maximizing) note("at its own size")
      })
    })
  })

const showings = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { showings: string[] }).showings)

test("the main window opens maximized, never showing at a smaller size first, and the design page's window at its own size", async ({
  launch,
}) => {
  // Given an app still on its splash, its windows' showings noted
  const app = await launch()
  await noteShowings(app)

  // When the main window shows, and Settings ▸ Design page is chosen
  await mainWindow(app)
  await choose(app, "design-page")

  // Then the main window showed once, maximized, and the design page's at its own size
  await expect
    .poll(() => showings(app))
    .toEqual(["app://app/ maximized", "app://app/design at its own size"])
})

test("the main window opens maximized on a later start too", async ({
  launch,
}) => {
  // Given an app that has run before and quit, started again on the same data
  const first = await launch()
  await mainWindow(first)
  await first.close()
  const app = await launch()
  await noteShowings(app)

  // When the main window shows
  await mainWindow(app)

  // Then it showed once, maximized
  expect(await showings(app)).toEqual(["app://app/ maximized"])
})

withConnection(
  "the main window opens maximized after Restart too, and neither the failure window nor the splash before it",
  async ({ launch, connection: { port, end } }) => {
    // Given an app waiting for a port that is held, its windows' showings noted
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    await noteShowings(app)

    // When the failure window shows, the port is freed, and Restart is clicked
    const failed = await failureWindow(app)
    end()
    await failed.getByRole("button", { name: "Restart" }).click()
    await mainWindow(app)

    // Then the failure window and the splash showed at their own size, and the main window once, maximized
    expect(await showings(app)).toEqual([
      "new at its own size",
      "splash at its own size",
      "app://app/ maximized",
    ])
  }
)

test("the API key window opens at 560 × 380, and the design page's at the main window's un-maximized size", async ({
  app,
}) => {
  // Given the main window, the next windows' showings noted
  await mainWindow(app)
  await noteShowings(app)

  // When Settings ▸ API key… and Settings ▸ Design page are chosen
  await choose(app, "api-key")
  await windowAt(app, "app://api-key/")
  await choose(app, "design-page")
  await windowAt(app, "app://app/design")
  const { keys, design, screen } = await app.evaluate(
    ({ BrowserWindow, screen }) => {
      const sizeOf = (url: string) =>
        BrowserWindow.getAllWindows()
          .find((window) => window.webContents.getURL().startsWith(url))!
          .getSize() as [number, number]
      return {
        keys: sizeOf("app://api-key/"),
        design: sizeOf("app://app/design"),
        screen: screen.getPrimaryDisplay().workArea,
      }
    }
  )

  // Then each has its size, within the pixel a window manager rounds, and none was maximized
  const size = mainWindowSize(screen)
  expect(Math.abs(keys[0] - 560)).toBeLessThanOrEqual(1)
  expect(Math.abs(keys[1] - 380)).toBeLessThanOrEqual(1)
  expect(Math.abs(design[0] - size.width)).toBeLessThanOrEqual(1)
  expect(Math.abs(design[1] - size.height)).toBeLessThanOrEqual(1)
  await expect
    .poll(() => showings(app))
    .toEqual(["new at its own size", "app://app/design at its own size"])
})

test("the main window, un-maximized, is 1280 × 800, or what the screen has of it, and can't be made narrower than the layout supports", async ({
  app,
}) => {
  // Given the main window of a fresh app, un-maximized where a window manager maximized it
  await mainWindow(app)
  const room = await app.evaluate(async ({ BrowserWindow, screen }) => {
    const main = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().startsWith("app://app/")
    )!
    if (!main.isMaximized()) return screen.getPrimaryDisplay().workArea
    const [width, height] = main.getSize() as [number, number]
    main.unmaximize()
    // It can take a second resize to fit a screen whose bars its work area doesn't count
    do
      await new Promise<void>((resolve) => main.once("resize", () => resolve()))
    while (main.getSize()[0]! > width || main.getSize()[1]! > height)
    return { width, height }
  })

  // When its size is read as it opened, and again once it is made as small as it goes
  const { opened, narrowed } = await app.evaluate(({ BrowserWindow }) => {
    const main = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().startsWith("app://app/")
    )!
    const [width, height] = main.getSize() as [number, number]
    main.setSize(200, height)
    return { opened: { width, height }, narrowed: main.getSize()[0]! }
  })

  // Then each is what the screen allows, within the pixel a window manager rounds
  const size = mainWindowSize(room)
  expect(Math.abs(opened.width - size.width)).toBeLessThanOrEqual(1)
  expect(Math.abs(opened.height - size.height)).toBeLessThanOrEqual(1)
  expect(Math.abs(narrowed - size.minWidth)).toBeLessThanOrEqual(1)
})

test("the main window, un-maximized, is no larger than it was maximized, which is all the room the screen has", async ({
  app,
}) => {
  // Given the main window, on a screen whose bars leave less room than it says it has free
  await mainWindow(app)

  // When a window manager gives it that room, maximized, and then its own size back
  const size = await app.evaluate(async ({ BrowserWindow }) => {
    const main = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().startsWith("app://app/")
    )!
    const resized = async (maximized: boolean, to: [number, number]) => {
      main.isMaximized = () => maximized
      const done = new Promise<void>((resolve) =>
        main.once("resize", () => setImmediate(resolve))
      )
      main.setSize(...to)
      await done
    }
    await resized(true, [1100, 700])
    await resized(false, [1200, 750])
    return main.getSize()
  })

  // Then it is made to fit it
  expect(size).toEqual([1100, 700])
})

test("the main window takes the whole screen in full screen, and still fits its room once un-maximized after", async ({
  app,
}) => {
  // Given the main window, maximized within the screen's bars
  await mainWindow(app)

  // When a window manager gives it the whole screen in full screen, then its room back, then its own size
  const sizes = await app.evaluate(async ({ BrowserWindow }) => {
    const main = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().startsWith("app://app/")
    )!
    const resized = async (
      state: "maximized" | "full screen" | "un-maximized",
      to: [number, number]
    ) => {
      main.isMaximized = () => state === "maximized"
      main.isFullScreen = () => state === "full screen"
      const done = new Promise<void>((resolve) =>
        main.once("resize", () => setImmediate(resolve))
      )
      main.setSize(...to)
      await done
      return main.getSize()
    }
    await resized("maximized", [1100, 700])
    const full = await resized("full screen", [1150, 760])
    await resized("maximized", [1100, 700])
    return { full, unmaximized: await resized("un-maximized", [1200, 750]) }
  })

  // Then it keeps the whole screen, and after that is made to fit its room
  expect(sizes).toEqual({ full: [1150, 760], unmaximized: [1100, 700] })
})

test("the main window has no narrowest width while maximized", async ({
  app,
}) => {
  // Given the main window, whose narrowest width GNOME on Wayland adds the window's shadow to
  await mainWindow(app)

  // When a window manager maximizes it, and then un-maximizes it
  const { maximized, unmaximized, screen } = await app.evaluate(
    ({ BrowserWindow, screen }) => {
      const main = BrowserWindow.getAllWindows().find((window) =>
        window.webContents.getURL().startsWith("app://app/")
      )!
      const narrowestAfter = (event: "maximize" | "unmaximize") => {
        main.emit(event)
        return main.getMinimumSize()[0]!
      }
      return {
        maximized: narrowestAfter("maximize"),
        unmaximized: narrowestAfter("unmaximize"),
        screen: screen.getPrimaryDisplay().workArea,
      }
    }
  )

  // Then it has none until it is un-maximized
  expect(maximized).toBe(0)
  expect(unmaximized).toBe(mainWindowSize(screen).minWidth)
})

withHeldPort(
  "closing the failure window quits the app, with the API key window open beside it",
  async ({ launch, heldPort: port }) => {
    // Given an app that can't start its backend, and the API key window opened from the failure window's menu
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })
    const failed = await failureWindow(app)
    await choose(app, "api-key")
    await windowAt(app, "app://api-key/")

    // When the failure window closes
    const closed = app.waitForEvent("close")
    await failed.close()

    // Then the API key window closed with it, so the app has quit
    await closed
  }
)

withHeldPort(
  "the failure window opens at the main window's un-maximized size",
  async ({ launch, heldPort: port }) => {
    // Given an app that can't start its backend, since something else holds its port
    const app = await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })

    // When the failure window shows
    await failureWindow(app)
    const { opened, screen } = await app.evaluate(
      ({ BrowserWindow, screen }) => {
        const failure = BrowserWindow.getAllWindows().find((window) =>
          window.webContents.getURL().startsWith("app://failure/")
        )!
        const [width, height] = failure.getSize() as [number, number]
        return {
          opened: { width, height },
          screen: screen.getPrimaryDisplay().workArea,
        }
      }
    )

    // Then its size is the main window's un-maximized, within the pixel a window manager rounds
    const size = mainWindowSize(screen)
    expect(Math.abs(opened.width - size.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(opened.height - size.height)).toBeLessThanOrEqual(1)
  }
)

test("seed answers what the API answers from the newest app the test launched, with environment of its own, and fails on a refusal", async ({
  dirs,
  launch,
  seed,
}) => {
  // Given the app launched by the test itself, its backend on a port the test chose
  const port = await freePort()
  await launch({ env: { DESKTOP_BACKEND_PORT: String(port) } })

  // When a call the UI token may make is sent through seed: the health check, which every app keeps
  const answer = await seed<{ status: string }>(
    "/api/actuator/health",
    undefined,
    "GET"
  )

  // Then the backend on that port answers it, with no credential in the test
  expect(answer.status).toBe("UP")
  const pid = String(backendPid(dirs.dataDir))
  expect(
    execFileSync("ps", ["-o", "args=", "-p", pid], { encoding: "utf8" })
  ).toContain(`--server.port=${port}`)
  // And a call the UI token may not make fails the seed, naming the status
  await expect(seed("/api/auth/api-key")).rejects.toThrow(
    /POST \/api\/auth\/api-key answered 403/
  )
})

test("a picked file reaches the backend, an empty one too, and one the shell can't read is answered 502 with why", async ({
  dirs,
  app,
}) => {
  // Given files a person picks, one empty and one deleted once picked, in an input beside the app's own page
  const page = await mainWindow(app)
  const input = await page.evaluateHandle(() => {
    const input = document.createElement("input")
    input.type = "file"
    document.body.append(input)
    return input
  })
  const post = async (name: string, content: string, gone = false) => {
    const file = join(dirs.root, name)
    writeFileSync(file, content)
    await input.asElement()!.setInputFiles(file)
    if (gone) unlinkSync(file)
    return input.evaluate(async (input) => {
      const form = new FormData()
      form.append("file", input.files![0]!)
      try {
        const response = await fetch("/api/actuator/health", {
          method: "POST",
          body: form,
        })
        return { status: response.status, text: await response.text() }
      } catch (error) {
        // A fetch that fails has no status, which 0 stands for.
        return { status: 0, text: String(error) }
      }
    })
  }

  // When each is posted as a form to an endpoint every app keeps, which takes no POST
  const empty = await post("empty.csv", "")
  const unreadable = await post("gone.csv", "a,b", true)

  // Then the empty one gets the backend's own refusal
  expect(empty.status).toBe(405)
  // And the unreadable one gets the shell's 502 with the reason, never a failed fetch
  expect(unreadable.status).toBe(502)
  expect(JSON.parse(unreadable.text)).toMatchObject({
    status: 502,
    detail: expect.stringMatching(/couldn't pass the request.*: \S/),
  })
})

test("an app that crashes leaves no backend running once its folders are released, and they go", async ({
  dirs,
  launch,
}) => {
  // Given the app running on folders inside the test's own, its backend up
  const crashed = dirsIn(join(dirs.root, "crashed"))
  const app = await launch({ dirs: crashed })
  await mainWindow(app)
  const pid = backendPid(crashed.dataDir)!

  // When Electron's main process is killed, as a crash does
  const electron = app.process()
  const exited = new Promise((resolve) => electron.once("exit", resolve))
  electron.kill("SIGKILL")
  await exited

  // Then its backend still runs on the folders
  expect(alive(pid)).toBe(true)

  // When the folders are released, as the dirs fixture does after every test
  await release(crashed.root)

  // Then the backend is gone, and the folders with it
  await expect.poll(() => alive(pid), { timeout: 5_000 }).toBe(false)
  expect(existsSync(crashed.root)).toBe(false)
})

test("quitting while the backend starts stops it quietly, with no failure", async ({
  dirs,
  app,
}) => {
  // Given the app launched, its backend spawned but not yet healthy
  let pid: number | undefined
  await expect
    .poll(() => (pid = backendPid(dirs.dataDir)), {
      timeout: 30_000,
      intervals: [20],
    })
    .toBeDefined()

  // When the app quits
  await app.close()

  // Then the backend is stopped, and the shell logged no failure
  await expect.poll(() => alive(pid!), { timeout: 20_000 }).toBe(false)
  const said = join(dirs.logDir, "desktop.log")
  expect(existsSync(said) ? readFileSync(said, "utf8") : "").not.toContain(
    "Failed"
  )
})

test("a backend that crashes shows the failure window with its log, and Restart brings it back", async ({
  dirs,
  launch,
}) => {
  // Given the app running on a copy of its backend, healthy
  const backend = backendCopy(dirs.root)
  const aside = join(dirs.root, "backend.aside")
  const app = await launch({
    env: { DESKTOP_BACKEND_JAR: join(backend, "app.jar") },
  })
  const violations = cspViolations(app)
  await mainWindow(app)
  const crashed = backendPid(dirs.dataDir)!
  const database = postgresPid(dirs.dataDir)!

  // When the backend is killed
  process.kill(crashed, "SIGKILL")
  const page = await failureWindow(app)

  // Then the PostgreSQL it started doesn't outlive it
  await expect.poll(() => alive(database), { timeout: 20_000 }).toBe(false)

  // Then the failure window says it stopped, with its last log lines and the log's path
  await expect(page.locator("#reason")).toContainText(
    "The backend stopped unexpectedly"
  )
  await expect(page.locator("pre")).toContainText("Started")
  await expect(page.locator("#log-path")).toHaveText(
    join(dirs.logDir, "backend.log")
  )

  // When the backend's folder goes missing, and Restart is clicked
  renameSync(backend, aside)
  const gone = page.waitForEvent("close")
  await page.getByRole("button", { name: "Restart" }).click()
  await gone
  const missing = await failureWindow(app)

  // Then the failure names the missing jar and the variable that named it, and shows none of the crashed launch's log lines
  await expect(missing.locator("#reason")).toContainText(
    /no backend jar at .*: DESKTOP_BACKEND_JAR names no file/i
  )
  await expect(missing.locator("main")).not.toContainText("Started")

  // When the backend is back, and Restart is clicked
  renameSync(aside, backend)
  await missing.getByRole("button", { name: "Restart" }).click()
  const again = await mainWindow(app)

  // Then a new backend answers UP through the main window
  expect((await health(again)).status).toBe("UP")
  const pid = backendPid(dirs.dataDir)
  expect(pid).not.toBe(crashed)
  // And no window, the splash each Restart shows among them, violated the shell's Content Security Policy
  expect(violations).toEqual([])

  // When the app quits
  await app.close()

  // Then no Java process is left
  await expect.poll(() => alive(pid!), { timeout: 20_000 }).toBe(false)
})

/** The backend's health on its loopback port, as a script outside the app calls it. */
const HEALTH_URL = `http://127.0.0.1:${process.env.DESKTOP_BACKEND_PORT ?? BACKEND_PORT}/api/actuator/health`

/** The status a script gets asking health with [key], or with none. */
const scriptStatus = async (key?: string) =>
  (
    await fetch(HEALTH_URL, {
      headers: key ? { Authorization: `Bearer ${key}` } : {},
    })
  ).status

/**
 * The status health answers a request with [key] that names [host] as its Host, as a page whose
 * own name a DNS rebinding pointed at the loopback address sends it. fetch won't set Host, so it
 * goes through node:http.
 */
const statusForHost = (host: string, key: string) =>
  new Promise<number>((resolve, reject) =>
    request(
      HEALTH_URL,
      { headers: { Host: host, Authorization: `Bearer ${key}` } },
      (response) => {
        response.resume()
        resolve(response.statusCode ?? 0)
      }
    )
      .on("error", reject)
      .end()
  )

/** The status the API key's endpoint answers a GET with [token], as a process holding it would ask. */
const keyEndpointStatus = async (token: string) =>
  (
    await fetch(
      HEALTH_URL.replace("/api/actuator/health", "/api/auth/api-key"),
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    )
  ).status

/** The variable [name] in process [pid]'s environment, read from /proc, Linux's. */
const environOf = (pid: number, name: string) =>
  readFileSync(`/proc/${pid}/environ`, "utf8")
    .split("\0")
    .find((line) => line.startsWith(`${name}=`))
    ?.slice(name.length + 1)

test("Settings ▸ API key… shows a key once, scripts call the API with it alone, regenerating it after a warning retires the old one, and it closes with the app", async ({
  dirs,
  launch,
}) => {
  // Given the app running, healthy, with no API key yet, launched from a terminal whose environment has the dev profile active
  const app = await launch({ env: { SPRING_PROFILES_ACTIVE: "dev" } })
  const violations = cspViolations(app)
  const page = await mainWindow(app)
  expect((await health(page)).status).toBe("UP")
  const pid = backendPid(dirs.dataDir)!

  // When a script calls the API with no key, or with the dev profile's public UI token
  // Then it is refused
  expect(await scriptStatus()).toBe(401)
  expect(await scriptStatus("dev-ui-token-not-a-secret")).toBe(401)
  if (process.platform === "linux") {
    // And the backend got the launch's two tokens in its environment, never on its command line, and no SPRING_ variable
    const ui = environOf(pid, "APP_LOCALAPI_UITOKEN")
    const shell = environOf(pid, "APP_LOCALAPI_SHELLTOKEN")
    expect(ui).toMatch(/^[0-9a-f]{64}$/)
    expect(shell).toMatch(/^[0-9a-f]{64}$/)
    expect(shell).not.toBe(ui)
    const cmdline = readFileSync(`/proc/${pid}/cmdline`, "utf8")
    expect(cmdline).not.toContain(ui!)
    expect(cmdline).not.toContain(shell!)
    expect(environOf(pid, "SPRING_PROFILES_ACTIVE")).toBeUndefined()
    // And the UI's token, which the renderer's calls carry, can't reach the key's endpoints, while the shell's own can
    expect(await keyEndpointStatus(ui!)).toBe(403)
    expect(await keyEndpointStatus(shell!)).toBe(200)
  }

  // When Settings ▸ API key… is chosen, and Generate clicked once the window knows there's no key
  await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()?.getMenuItemById("api-key")?.click()
  )
  const keys = await windowAt(app, "app://api-key/")
  await expect(keys.locator("#status")).toContainText("no API key")
  await keys.getByRole("button", { name: "Generate" }).click()
  await expect(keys.locator("#key")).toHaveText(/^api_[\w-]{43}$/)
  const key = (await keys.locator("#key").textContent())!

  // Then a script with the key is answered, one without it refused, and one naming a foreign Host refused as misdirected, key or not
  expect(await scriptStatus(key)).toBe(200)
  expect(await scriptStatus()).toBe(401)
  expect(await statusForHost("attacker.example", key)).toBe(421)
  // And Copy puts the key on the clipboard
  await keys.getByRole("button", { name: "Copy" }).click()
  await expect
    .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
    .toBe(key)
  // And the app's own renderer can't reach the key's endpoints
  const minted = await page.evaluate(() =>
    fetch("/api/auth/api-key", { method: "POST" }).then(
      (response) => response.status
    )
  )
  expect(minted).toBe(403)

  // When Regenerate is clicked
  await keys.getByRole("button", { name: "Regenerate" }).click()

  // Then it first warns that scripts using the key will stop working, and the key still works
  await expect(keys.locator("#warning")).toBeVisible()
  await expect(keys.locator("#warning")).toContainText("stop working")
  expect(await scriptStatus(key)).toBe(200)

  // When the regenerate is confirmed
  await keys.getByRole("button", { name: "Confirm regenerate" }).click()
  await expect(keys.locator("#key")).not.toHaveText(key)
  const regenerated = (await keys.locator("#key").textContent())!

  // Then the old key is refused, and the new one answered
  expect(await scriptStatus(key)).toBe(401)
  expect(await scriptStatus(regenerated)).toBe(200)
  // And neither window violated the shell's Content Security Policy on the way
  expect(violations).toEqual([])

  // When the main window is closed, the API key window still open
  const exited = new Promise((resolve) => app.process().once("exit", resolve))
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((each) => each.webContents.getURL().startsWith("app://app/"))
      ?.close()
  )

  // Then the API key window closes with it, and the app quits
  await exited
  // And no Java process is left once the app quits
  await expect.poll(() => alive(pid), { timeout: 20_000 }).toBe(false)
})

test("an agent with the API key opens an MCP session and lists the app's tools, one without the key is refused, and its open stream doesn't hold up quitting", async ({
  dirs,
  app,
}) => {
  // Given the app running, healthy, and an API key generated in Settings ▸ API key…
  const page = await mainWindow(app)
  expect((await health(page)).status).toBe("UP")
  const pid = backendPid(dirs.dataDir)
  const key = await generatedKey(app)

  // When an agent connects to /mcp with the key, as `claude mcp add --transport http` sets it up, and lists the tools in its session
  const session = await openedSession(key)
  const listed = await mcp({ id: 2, method: "tools/list" }, key, session)

  // Then the session opened at a revision the server names, and the tools are listed (which tools is the app's own, which its features' specs cover)
  expect(listed.status).toBe(200)
  expect(Array.isArray(listed.answer.result.tools)).toBe(true)

  // And an agent without the key is refused
  expect((await mcp(INITIALIZE)).status).toBe(401)

  // When the agent holds its stream for the server's messages open, as Claude Code does, and the app quits
  const stream = fetch(MCP_URL, {
    headers: { Accept: "text/event-stream", ...mcpHeaders(key, session) },
  }).then(async (response) => {
    await response.text()
    return response.status
  })
  // A round trip after it, so the stream is open on the server before the quit.
  expect((await mcp({ id: 4, method: "ping" }, key, session)).status).toBe(200)
  const quitting = Date.now()
  await app.close()

  // Then the app quits in seconds, not the backend's 20s shutdown phase, the server having ended the stream
  expect(Date.now() - quitting).toBeLessThan(10_000)
  expect(await stream).toBe(200)
  // And no Java process is left once the app quits
  await expect.poll(() => alive(pid!), { timeout: 20_000 }).toBe(false)
})

/** What a backup of the app's database is: its file's extension, and the bytes the file starts with. */
const BACKUP = { extension: "dump", magic: "PGDMP" }

/**
 * Stubs the native dialogs in [app]'s main process: the save and open dialogs answer [file], each
 * message box [response] (0 being Restore on the confirmation), and the boxes' options are recorded
 * in the main process's `boxes`, where [boxes] reads them.
 */
const stubDialogs = (
  app: ElectronApplication,
  file: string,
  response: number
) =>
  app.evaluate(
    ({ dialog }, { file, response }) => {
      const record = globalThis as {
        boxes?: { message: string; detail?: string }[]
      }
      record.boxes ??= []
      Object.assign(dialog, {
        showSaveDialog: async () => ({ canceled: false, filePath: file }),
        showOpenDialog: async () => ({ canceled: false, filePaths: [file] }),
        showMessageBox: async (...args: unknown[]) => {
          record.boxes!.push(
            args.at(-1) as { message: string; detail?: string }
          )
          return { response, checkboxChecked: false }
        },
      })
    },
    { file, response }
  )

/** The messages of the boxes [app] has shown since its dialogs were stubbed. */
const boxes = (app: ElectronApplication) =>
  app.evaluate(() =>
    ((globalThis as { boxes?: { message: string }[] }).boxes ?? []).map(
      ({ message }) => message
    )
  )

/** The detail of the box [app] showed last since its dialogs were stubbed. */
const lastDetail = (app: ElectronApplication) =>
  app.evaluate(
    () =>
      (globalThis as { boxes?: { detail?: string }[] }).boxes?.at(-1)?.detail
  )

test("File ▸ Back up… saves the data, and File ▸ Restore… brings it back on a fresh data folder once confirmed, the old key with it, keeping a safety copy", async ({
  dirs,
  launch,
}) => {
  // Given the app running on a data folder of its own, with an API key generated
  const backup = join(dirs.root, `backup.${BACKUP.extension}`)
  const first = await launch()
  await mainWindow(first)
  await choose(first, "api-key")
  const keys = await windowAt(first, "app://api-key/")
  await expect(keys.locator("#status")).toContainText("no API key")
  await keys.getByRole("button", { name: "Generate" }).click()
  await expect(keys.locator("#key")).toHaveText(/^api_[\w-]{43}$/)
  const key = (await keys.locator("#key").textContent())!

  // When File ▸ Back up… is chosen, the save dialog answering a name without an extension, as GTK's leaves it
  await stubDialogs(first, join(dirs.root, "backup"), 0)
  await choose(first, "back-up")

  // Then the backup is saved there with the database's extension, a backup of its kind, and the app says so
  await expect
    .poll(() => boxes(first), { timeout: 30_000 })
    .toEqual(["Backed up"])
  expect(
    readFileSync(backup).subarray(0, BACKUP.magic.length).toString("latin1")
  ).toBe(BACKUP.magic)
  await first.close()

  // Given the app relaunched on a fresh data folder, where the old key is refused
  const second = dirsIn(join(dirs.root, "second"))
  const app = await launch({ dirs: second })
  const page = await mainWindow(app)
  expect(await scriptStatus(key)).toBe(401)
  // And the renderer can't reach backup, restore or the restore's limit itself
  const reached = await page.evaluate(() =>
    Promise.all(
      [
        ["GET", "/api/backup"],
        ["PUT", "/api/backup"],
        ["GET", "/api/backup/limits"],
      ].map(([method, path]) =>
        fetch(path!, { method }).then((response) => response.status)
      )
    )
  )
  expect(reached).toEqual([403, 403, 403])

  // When File ▸ Restore… is chosen on the backup, and the confirmation cancelled
  await stubDialogs(app, backup, 1)
  await choose(app, "restore")

  // Then it asked, and nothing was restored
  await expect
    .poll(() => boxes(app))
    .toEqual(["Replace all of the app's data with this backup?"])
  expect(await scriptStatus(key)).toBe(401)

  // When it is chosen again, and confirmed
  await stubDialogs(app, backup, 0)
  const reloaded = page.waitForEvent("load", { timeout: 60_000 })
  await choose(app, "restore")

  // Then the app reloads on the restored data, healthy, says it restored, and the old key works again
  await reloaded
  await expect
    .poll(() => boxes(app), { timeout: 60_000 })
    .toEqual([
      "Replace all of the app's data with this backup?",
      "Replace all of the app's data with this backup?",
      "Restored",
    ])
  expect((await health(page)).status).toBe("UP")
  expect(await scriptStatus(key)).toBe(200)
  // And the fresh folder's data from before the restore was saved first, where the app says
  expect(await lastDetail(app)).toMatch(
    /saved as the database before_restore_\d{8}_\d{6}_\d{6} inside the app's PostgreSQL\.$/
  )
})

/** The pid of the PostgreSQL server on the cluster in [dataDir], from its postmaster.pid, if it runs. */
function postgresPid(dataDir: string): number | undefined {
  const lock = join(dataDir, "postgres", "data", "postmaster.pid")
  if (!existsSync(lock)) return undefined
  const pid = Number(readFileSync(lock, "utf8").split("\n")[0])
  return Number.isInteger(pid) && alive(pid) ? pid : undefined
}

/** The PostgreSQL binaries the app under test runs: in the packaged app's resources, else where the backend's build put them. */
const postgresBinaries = () =>
  subject.packaged
    ? join(subject.resources, "postgres")
    : join(root, "..", "backend", "build", "postgresql")

test("the backend runs its PostgreSQL from the binaries the app ships, as its own child on the loopback address, and stops it cleanly on quit", async ({
  dirs,
  launch,
}) => {
  onlyLinux("/proc is Linux's")
  // Given a data folder of its own, and the app launched
  const app = await launch()

  // When the main window shows
  await mainWindow(app)
  const pid = postgresPid(dirs.dataDir)
  const java = backendPid(dirs.dataDir)

  // Then PostgreSQL runs from the shipped binaries, as the backend's child, listening on 127.0.0.1 alone with no Unix socket
  expect(pid).toBeDefined()
  expect(readlinkSync(`/proc/${pid}/exe`)).toBe(
    realpathSync(join(postgresBinaries(), "bin", "postgres"))
  )
  expect(
    Number(
      readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1]!.split(" ")[1]
    )
  ).toBe(java)
  const command = readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0")
  expect(command).toEqual(
    expect.arrayContaining([
      "listen_addresses=127.0.0.1",
      "unix_socket_directories=",
    ])
  )

  // When the app quits
  await app.close()

  // Then its PostgreSQL has stopped with it, by a fast shutdown of its own, never killed
  await expect.poll(() => alive(pid!), { timeout: 20_000 }).toBe(false)
  const log = readFileSync(
    join(dirs.dataDir, "postgres", "postgres.log"),
    "utf8"
  )
  expect(log).toContain("received fast shutdown request")
  expect(log).toContain("database system is shut down")
  expect(log).not.toContain("immediate shutdown")
})

test("data a newer major version of PostgreSQL made, as a downgraded app finds it, shows the failure window saying so, and leaves the data alone", async ({
  dirs,
  launch,
}) => {
  // Given a data folder whose cluster a PostgreSQL newer than the app's made
  const cluster = join(dirs.dataDir, "postgres", "data")
  mkdirSync(cluster, { recursive: true })
  writeFileSync(join(cluster, "PG_VERSION"), "99\n")
  const app = await launch()

  // When the app starts
  const page = await failureWindow(app)

  // Then the failure window says the app can't read the data and to run the app that made it, which is untouched
  await expect(page.locator("#reason")).toContainText(
    "a version of PostgreSQL this version of the app can't read"
  )
  await expect(page.locator("#hint")).toContainText(
    "Run the version of the app that made the data"
  )
  await expect(page.locator("pre")).toContainText("made by PostgreSQL 99")
  expect(readFileSync(join(cluster, "PG_VERSION"), "utf8")).toBe("99\n")
})

/** The major version of the PostgreSQL in [binaries], such as 18. */
const majorOf = (binaries: string) =>
  /\(PostgreSQL\) (\d+)/.exec(
    execFileSync(join(binaries, "bin", "postgres"), ["--version"], {
      encoding: "utf8",
    })
  )![1]!

/** The PostgreSQL major before the app's, which the backend's build downloads for this test. */
const previousBinaries = join(
  root,
  "..",
  "backend",
  "build",
  "postgresql-previous"
)

/** Generates an API key through Settings ▸ API key… in [app], and returns it. */
async function generateKey(app: ElectronApplication): Promise<string> {
  await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()?.getMenuItemById("api-key")?.click()
  )
  const keys = await windowAt(app, "app://api-key/")
  await expect(keys.locator("#status")).toContainText("no API key")
  await keys.getByRole("button", { name: "Generate" }).click()
  await expect(keys.locator("#key")).toHaveText(/^api_[\w-]{43}$/)
  return (await keys.locator("#key").textContent())!
}

test("an update that brings a new major version of PostgreSQL upgrades the data behind the splash, keeping it all, and the old data goes on the start after", async ({
  dirs,
  launch,
}) => {
  onlyLinux("the bundled PostgreSQL is Linux's")
  test.skip(
    !existsSync(join(previousBinaries, "bin", "postgres")),
    `the previous major's PostgreSQL isn't in ${previousBinaries}: scripts/e2e.ts downloads it only when it builds the app, on x86_64 Linux`
  )
  // Given data the app made on the previous major's PostgreSQL, with an API key, as the app before an update left it
  const previous = majorOf(previousBinaries)
  const bundled = majorOf(postgresBinaries())
  const home = join(dirs.dataDir, "postgres")
  const before = await launch({
    env: { DESKTOP_POSTGRES_DIR: previousBinaries },
  })
  await mainWindow(before)
  const key = await generateKey(before)
  await before.close()
  expect(readFileSync(join(home, "data", "PG_VERSION"), "utf8").trim()).toBe(
    previous
  )

  // When the updated app, on its own PostgreSQL, starts on it
  const updated = await launch()
  const splash = await windowAt(updated, "data:")

  // Then the splash says it is upgrading the data, on one line below its image's rune
  await expect(async () => {
    const layout = await splashLayout(splash)
    expect(layout).toMatchObject({
      words: `Upgrading your data to PostgreSQL ${bundled}…`,
      lines: 1,
      inside: true,
    })
    // An image that didn't load has no size
    expect(Math.min(...layout.image)).toBeGreaterThan(0)
    expect(layout.textTop).toBeGreaterThan(RUNE_BOTTOM)
  }).toPass({ timeout: 60_000 })

  // When the upgrade is over
  await mainWindow(updated)

  // Then the log has what the splash said, the cluster is the new major's, and the key still works
  expect(readFileSync(join(dirs.logDir, "desktop.log"), "utf8")).toContain(
    `Upgrading your data to PostgreSQL ${bundled}…`
  )
  expect(readFileSync(join(home, "data", "PG_VERSION"), "utf8").trim()).toBe(
    bundled
  )
  expect(await scriptStatus(key)).toBe(200)
  // And the old data and the old PostgreSQL are kept, for this start
  expect(
    readdirSync(home).filter((name) => name.startsWith(`data.pg${previous}-`))
  ).toHaveLength(1)
  expect(existsSync(join(home, "runtime", previous))).toBe(true)
  await updated.close()

  // When the app starts again
  const again = await launch()
  await mainWindow(again)

  // Then the old data and the old PostgreSQL are gone once it is fully up, and the key still works
  await expect
    .poll(() => readdirSync(home).filter((name) => name.startsWith("data.pg")))
    .toEqual([])
  await expect.poll(() => readdirSync(join(home, "runtime"))).toEqual([bundled])
  expect(await scriptStatus(key)).toBe(200)
})

/** What Electron needs of the environment to show a window, the port the tests were given, and nothing else. */
const BARE_ENV = [
  "DESKTOP_BACKEND_PORT",
  "DISPLAY",
  "XAUTHORITY",
  "WAYLAND_DISPLAY",
  "XDG_RUNTIME_DIR",
  "HOME",
]

test("the packaged app runs its backend on the runtime it bundles, with the AOT cache, never on a Java of the machine's", async ({
  dirs,
  launch,
}) => {
  onlyPackaged("the app is packaged for Linux only, and /proc is Linux's")
  // Given a PATH holding only a decoy java, which fails and leaves a mark, and JAVA_HOME naming no folder
  const bin = join(dirs.root, "bin")
  const mark = join(dirs.root, "decoy-ran")
  mkdirSync(bin)
  writeFileSync(join(bin, "java"), `#!/bin/sh\ntouch '${mark}'\nexit 1\n`)
  chmodSync(join(bin, "java"), 0o755)
  const bare = Object.fromEntries(
    BARE_ENV.flatMap((key) =>
      process.env[key] ? [[key, process.env[key]!]] : []
    )
  )
  const app = await launch({
    env: { PATH: bin, JAVA_HOME: join(dirs.root, "no-jdk") },
    base: bare,
  })

  // When the main window shows
  const page = await mainWindow(app)
  const pid = backendPid(dirs.dataDir)

  // Then the backend answers UP, its JVM is the bundled runtime's, it has mapped the AOT cache, and the decoy never ran
  expect((await health(page)).status).toBe("UP")
  expect(pid).toBeDefined()
  expect(readlinkSync(`/proc/${pid}/exe`)).toBe(
    realpathSync(join(resources(), "runtime", "bin", "java"))
  )
  expect(readFileSync(`/proc/${pid}/maps`, "utf8")).toContain(
    realpathSync(join(resources(), "backend", "app.aot"))
  )
  expect(existsSync(mark)).toBe(false)

  // When the app quits
  await app.close()

  // Then no Java process is left
  await expect.poll(() => alive(pid!), { timeout: 20_000 }).toBe(false)
})

test("the bundled runtime formats in the user's language, with the locale data jdeps can't see", () => {
  onlyPackaged("the app is packaged for Linux only")
  // Given the bundled runtime, and a Danish user
  const java = join(resources(), "runtime", "bin", "java")

  // When it reports its locale settings for Danish
  const { stdout, stderr } = spawnSync(
    java,
    [
      "-Duser.language=da",
      "-Duser.country=DK",
      "-XshowSettings:locale",
      "-version",
    ],
    { encoding: "utf8" }
  )
  const settings = stdout + stderr

  // Then it names the locale in Danish, and has Danish among its locales
  expect(settings).toMatch(/default format locale = dansk \(Danmark\)/)
  expect(settings).toMatch(/available locales = [^]*\bda_DK\b/)
})
