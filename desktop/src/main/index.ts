import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net,
  protocol,
  screen,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type Session,
} from "electron"
import type { ChildProcess } from "node:child_process"
import { existsSync, readdirSync, statSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import {
  API_KEY_ORIGIN,
  API_KEY_URL,
  apiKeyPage,
  apiKeyStatus,
  fromApiKeyPage,
  generateApiKey,
} from "./apikey.ts"
import {
  backupFilters,
  backupMenu,
  backupName,
  progressPage,
  withExtension,
  type Dialogs,
} from "./backup.ts"
import {
  closed,
  databaseFailure,
  glibcFailure,
  glibcReader,
  UpgradeWatch,
  healthUrl,
  healthWaitFor,
  javaArgs,
  javaFailure,
  portWait,
  running,
  signalGroup,
  spawnBackend,
  stopBackend,
  sweepGroup,
  waitForHealth,
} from "./backend.ts"
import {
  FAILURE_ORIGIN,
  FAILURE_URL,
  StartupFailure,
  failurePage,
  fromFailurePage,
  portHeldFailure,
  portTakenFailure,
  type Failure,
} from "./failure.ts"
import { lifecycle, type Running } from "./lifecycle.ts"
import { LogTail, RotatingLog } from "./log.ts"
import { menuTemplate } from "./menu.ts"
import { PAGE_CSP, SPLASH_COLOUR, splashUrl } from "./page.ts"
// Built into the bundle as data URLs, so the packaged app has them with no file to find.
import windowIcon from "../../build-resources/icons/256x256.png?inline"
import splashImage from "./splash.jpeg?inline"
import {
  APP_ORIGIN,
  SCHEME,
  assetPath,
  contentType,
  forwarded,
  forwardHeaders,
  forwardUrl,
  isApiCall,
  isShellCall,
  withStyleNonce,
} from "./protocol.ts"
import { COPY, GENERATE, STATUS } from "../preload/apikey-page.ts"
import { QUIT, RESTART } from "../preload/buttons.ts"
import {
  cspFor,
  guardContents,
  spaCsp,
  styleNonce,
  webPreferences,
  withPolicy,
} from "./security.ts"
import {
  logDirFrom,
  resolveAotCache,
  resolveJar,
  settingsFrom,
  type Settings,
} from "./settings.ts"
import { bearer, tokensFor, type Tokens } from "./token.ts"
import { mainWindowSize, Windows, type Beside, type Role } from "./windows.ts"

// app:// is a standard, secure scheme, so the SPA gets an origin of its own, fetch, and relative
// /api calls (https://www.electronjs.org/docs/latest/api/protocol#protocolregisterschemesasprivilegedcustomschemes).
// It must be registered before the app is ready.
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
])

/** How many of the backend's last log lines the failure page shows. */
const TAIL_LINES = 60

/** The machine's glibc version, read once, however often the backend starts. */
const runtimeGlibc = glibcReader(process.report)

/** The splash, main and failure windows, and those beside a screen, which close with it. */
const windows = new Windows<BrowserWindow>()
/** The key the API key window showed, which Copy copies and closing the window forgets. */
let shownKey: string | null = null
/**
 * The tokens of the backend this launch runs or attaches to (skrymer-ai ADR 0034): the shell adds
 * the UI's to each API call it forwards for the renderer and keeps its own for its own calls, and
 * the renderer never sees either.
 */
let tokens: Tokens = { ui: "", shell: "" }
/** The settings, resolved at each launch, before its windows open. */
let current: Settings | null = null
/** The page the failure window shows, served from app://failure. */
let failureHtml = ""
/** The backend's log, and the tail of this launch's output, for the failure page. */
let backendLog: RotatingLog | null = null
let tail = new LogTail(TAIL_LINES)
let shellLog: RotatingLog | null = null

/** Where the logs go before any settings are read: Electron's logs folder, or the override. */
const logDir = () => logDirFrom(process.env, app.getPath("logs"))

/** Says [line] on the shell's console and in desktop.log. */
function say(line: string) {
  console.log(line)
  shellLog ??= new RotatingLog(join(logDir(), "desktop.log"))
  shellLog.write(`${new Date().toISOString()} ${line}\n`)
}

/**
 * The settings from the environment; in spawn mode, the jar bootJar wrote when it names a folder,
 * and the AOT cache when a packaged app has it.
 */
function settings(): Settings {
  const read = settingsFrom(process.env, {
    userData: app.getPath("userData"),
    logs: app.getPath("logs"),
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
    isPackaged: app.isPackaged,
  })
  const disk = {
    exists: existsSync,
    isDirectory: (path: string) =>
      existsSync(path) && statSync(path).isDirectory(),
    list: (path: string) => readdirSync(path),
  }
  return resolveAotCache(resolveJar(read, disk), disk)
}

/**
 * No permission is ever granted, and every response carries one policy: an app:// page keeps the one
 * serveApp gave it, with its nonce, since webRequest sees protocol.handle's responses too
 * (https://www.electronjs.org/docs/latest/api/protocol#protocolhandlescheme-handler).
 */
function harden(ses: Session) {
  ses.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false)
  )
  ses.setPermissionCheckHandler(() => false)
  ses.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: withPolicy(
        details.responseHeaders,
        details.url,
        current?.devUrl ?? null
      ),
    })
  })
}

// Every window has njord's icon, which X11 takes from the window itself. Wayland takes it from the
// installed app's launcher entry, and macOS from the app, where a window has none to set.
if (process.platform !== "darwin") {
  const icon = nativeImage.createFromDataURL(windowIcon)
  app.on("browser-window-created", (_event, window) => window.setIcon(icon))
}

// Every window, the splash included, is guarded with the settings resolved at launch.
app.on("web-contents-created", (_event, contents) =>
  guardContents(contents, current?.devUrl ?? null)
)

/**
 * Serves the failure page from app://failure, the API key page from app://api-key, and the built
 * SPA from app://app, forwarding its /api calls to the backend with the UI token, but never those
 * for the API key's or backup's endpoints: the backend refuses the UI token there anyway, and only
 * the API key window and the File menu reach them, through the main process, with the shell's own.
 */
function serveApp() {
  protocol.handle(SCHEME, async (request) => {
    if (request.url.startsWith(FAILURE_URL))
      return new Response(failureHtml, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": PAGE_CSP,
        },
      })
    if (request.url.startsWith(API_KEY_URL))
      return new Response(apiKeyPage(app.getName()), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": PAGE_CSP,
        },
      })
    if (!current) return new Response("Not found", { status: 404 })
    if (isApiCall(request.url)) {
      if (isShellCall(request.url))
        return new Response("Forbidden", { status: 403 })
      const { port } = current
      // Electron can't read an empty blob in a body, such as a `new File([], …)` or an empty file sent
      // as the whole body, so that call gets the 502. An empty file picked from disk arrives in a form.
      // Reading the body here first fails the same way, and takes more memory for a large body.
      return forwarded(
        () =>
          net.fetch(forwardUrl(request.url, port), {
            method: request.method,
            headers: forwardHeaders(request.headers, tokens.ui),
            body: request.body,
            duplex: "half",
          } as RequestInit),
        (reason) =>
          say(
            `Couldn't forward ${request.method} ${new URL(request.url).pathname}: ${reason}`
          )
      )
    }
    const file = assetPath(current.frontendDir, request.url, existsSync)
    if (!file) return new Response("Forbidden", { status: 403 })
    try {
      const body = await readFile(file)
      const type = contentType(file)
      // The SPA's page names a fresh style nonce, which its own policy allows (skrymer-ai ADR 0053).
      if (type.startsWith("text/html")) {
        const nonce = styleNonce()
        return new Response(withStyleNonce(body.toString("utf8"), nonce), {
          headers: {
            "Content-Type": type,
            "Content-Security-Policy": spaCsp(nonce),
          },
        })
      }
      return new Response(body, {
        headers: {
          "Content-Type": type,
          "Content-Security-Policy": cspFor(request.url, null),
        },
      })
    } catch {
      return new Response("Not found", { status: 404 })
    }
  })
}

function window(options: { show: boolean; preload?: string; large: boolean }) {
  const next = new BrowserWindow({
    ...(options.large
      ? mainWindowSize(screen.getPrimaryDisplay().workArea)
      : // The splash: its image's proportions, and its colour behind its page.
        { width: 630, height: 360, backgroundColor: SPLASH_COLOUR }),
    show: options.show,
    frame: options.large,
    webPreferences: webPreferences({
      preload: options.preload,
      dev: current?.devUrl != null,
      args: [`--desktop-version=${app.getVersion()}`],
    }),
  })
  keepOnScreen(next)
  return next
}

/** Keeps [window] within its screen as it is maximized and un-maximized, which GNOME on Wayland doesn't. */
function keepOnScreen(window: BrowserWindow) {
  // GNOME adds the window's shadow to its minimum width, so, maximized with one, it would be wider
  // than a screen of that width.
  const [minWidth, minHeight] = window.getMinimumSize() as [number, number]
  window.on("maximize", () => window.setMinimumSize(0, 0))
  window.on("unmaximize", () => window.setMinimumSize(minWidth, minHeight))
  // The screen's work area counts its bars as free there, so only the maximized size shows the room.
  let room: [number, number] | null = null
  window.on("resize", () => {
    // Full screen covers the bars, so it is larger than the room, and comes between the two sizes.
    if (window.isFullScreen()) return
    const [width, height] = window.getSize() as [number, number]
    if (window.isMaximized()) {
      room = [width, height]
      return
    }
    if (!room) return
    const [roomWidth, roomHeight] = room
    room = null
    if (width > roomWidth || height > roomHeight)
      window.setSize(Math.min(width, roomWidth), Math.min(height, roomHeight))
  })
}

const preload = (name: string) =>
  join(import.meta.dirname, `../preload/${name}.cjs`)

/** Shows the splash in [splash], saying what the app is [doing]: starting, when null. */
const showSplash = (splash: BrowserWindow | null, doing: string | null) => {
  const shown = doing ?? `Starting ${app.getName()}…`
  void splash?.loadURL(splashUrl(app.getName(), shown, splashImage))
}

/** Makes [next] the window in [role] until it closes, when those that belong to it close too. */
function open(role: Role, next: BrowserWindow) {
  windows.set(role, next)
  next.once("closed", () => {
    if (windows.get(role) === null) windows.closed(role)
  })
}

/**
 * Opens [next] as the screen in [role]. The user closing it quits the app, whatever is open beside it
 * or still hidden: window-all-closed waits for those too. The app's own destroy() is no such close.
 */
function openScreen(role: Exclude<Role, Beside>, next: BrowserWindow) {
  open(role, next)
  next.once("close", () => app.quit())
}

// Each screen shows its own window before the last closes, so the app always has one on screen; the
// windows beside a screen go with it.
const screens = {
  splash() {
    // Hidden until its page is painted: X11 shows a window near-white before its own colour. The
    // failure window that Restart was clicked on stays until then.
    const next = window({ show: false, large: false })
    next.once("ready-to-show", () => {
      next.show()
      windows.get("failed")?.destroy()
    })
    showSplash(next, null)
    openScreen("splash", next)
  },
  async main() {
    const next = window({ show: false, preload: preload("index"), large: true })
    openScreen("main", next)
    next.once("ready-to-show", () => {
      // Shows the hidden window too, so it is maximized from the start.
      next.maximize()
      windows.closeAllBut(next)
    })
    await next.loadURL(current?.devUrl ?? `${APP_ORIGIN}/`)
  },
  failure(failure: Failure) {
    say(`Failed: ${failure.reason}`)
    // In attach mode the backend's output went to `just up`'s terminal, not to a log of the shell's.
    const logPath =
      current?.mode === "attach"
        ? null
        : join(current?.logDir ?? logDir(), "backend.log")
    failureHtml = failurePage({
      app: app.getName(),
      failure,
      tail: tail.lines(),
      logPath,
    })
    const next = window({
      show: true,
      preload: preload("failure"),
      large: true,
    })
    void next.loadURL(FAILURE_URL)
    windows.closeAllBut(null)
    openScreen("failed", next)
  },
}

/** Brings the window in [role] forward when it is open already, else opens the one [create] makes. */
function openBeside(role: Beside, create: () => BrowserWindow) {
  const already = windows.get(role)
  if (already) return bringForward(already)
  open(role, create())
}

/**
 * Hides [window] and shows it again: GNOME on Wayland puts a window shown anew in front, and refuses
 * one that asks for the focus from a menu. One not shown yet shows itself once its page is painted.
 */
function bringForward(window: BrowserWindow) {
  // Restoring a window that isn't minimized would undo its being maximized.
  if (window.isMinimized()) window.restore()
  else if (!window.isVisible()) return
  window.hide()
  window.show()
}

const openApiKey = () =>
  openBeside("keys", () => {
    const next = new BrowserWindow({
      width: 560,
      height: 380,
      title: `${app.getName()}: API key`,
      webPreferences: webPreferences({
        preload: preload("api-key"),
        dev: current?.devUrl != null,
      }),
    })
    next.once("closed", () => (shownKey = null))
    void next.loadURL(API_KEY_URL)
    return next
  })

/** Opens the design page, which the SPA holds, so there is none until the settings say where that is. */
const openDesignPage = () => {
  if (!current) return
  openBeside("design", () => {
    const next = window({ show: false, preload: preload("index"), large: true })
    // The page names itself as the main window's does, so the window keeps a title of its own.
    next.on("page-title-updated", (event) => event.preventDefault())
    next.setTitle(`${app.getName()}: Design page`)
    next.once("ready-to-show", () => next.show())
    void next.loadURL(
      new URL("/design", current?.devUrl ?? APP_ORIGIN).toString()
    )
    return next
  })
}

/** The main window, which the backup and restore dialogs belong to, when it is open. */
const mainWindow = () => windows.get("main")

/**
 * [show] as a sheet of the main window when it is open, so the dialog stays over it, else on its own:
 * Electron's dialogs take the parent window as an optional first argument.
 */
const withParent = <O, R>(
  show: {
    (parent: BrowserWindow, options: O): Promise<R>
    (options: O): Promise<R>
  },
  options: O
): Promise<R> => {
  const parent = mainWindow()
  return parent ? show(parent, options) : show(options)
}

/**
 * The backup and restore dialogs: Electron's own, looked up on `dialog` at each call, so the e2e
 * tests can stub them from the main process (https://www.electronjs.org/docs/latest/api/dialog).
 */
const backupDialogs: Dialogs = {
  async saveTo(defaultPath, extension) {
    const { canceled, filePath } = await withParent(dialog.showSaveDialog, {
      title: "Back up",
      defaultPath,
      filters: [backupFilters(extension)[0]!],
    })
    return canceled || !filePath ? null : withExtension(filePath, extension)
  },
  async openBackup(extension) {
    const { canceled, filePaths } = await withParent(dialog.showOpenDialog, {
      title: "Restore",
      properties: ["openFile" as const],
      filters: backupFilters(extension),
    })
    return canceled ? null : (filePaths[0] ?? null)
  },
  async confirmRestore({ message, detail }) {
    const { response } = await withParent(dialog.showMessageBox, {
      type: "warning" as const,
      buttons: ["Restore", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      message,
      detail,
    })
    return response === 0
  },
  async tell({ type, message, detail }) {
    say(`${message}: ${detail}`)
    await withParent(dialog.showMessageBox, {
      type,
      message,
      detail,
      buttons: ["OK"],
    })
  },
}

/** The window that says a restore is running, over the main window, which it keeps the user out of meanwhile. */
let restoring: BrowserWindow | null = null

/**
 * File ▸ Back up… and Restore…: they ask the backend once it is healthy, the main window open, with
 * the shell's own token. A restore replaces the data under the main window, so it reloads after.
 */
const backups = backupMenu({
  dialogs: backupDialogs,
  backend: () =>
    current && mainWindow()
      ? { port: current.port, token: tokens.shell }
      : null,
  progress: {
    show() {
      const parent = mainWindow()
      restoring = new BrowserWindow({
        width: 420,
        height: 160,
        ...(parent ? { parent, modal: true } : {}),
        resizable: false,
        minimizable: false,
        closable: false,
        title: `Restoring ${app.getName()}`,
        webPreferences: webPreferences({ dev: current?.devUrl != null }),
      })
      void restoring.loadURL(progressPage(app.getName()))
    },
    hide() {
      if (restoring && !restoring.isDestroyed()) restoring.destroy()
      restoring = null
    },
  },
  reload: () => mainWindow()?.webContents.reload(),
  defaultPath: (extension) =>
    join(
      app.getPath("documents"),
      backupName(app.getName(), new Date(), extension)
    ),
})

/** Passes [child]'s output to its launch's [log], the failure page's [tail] and the shell's console. */
function capture(child: ChildProcess, log: RotatingLog, tail: LogTail) {
  for (const stream of [child.stdout, child.stderr]) {
    stream?.setEncoding("utf8")
    stream?.on("data", (chunk: string) => {
      log.write(chunk)
      tail.push(chunk)
      process.stdout.write(chunk)
    })
  }
}

/** Kills [child]'s process group if the app gets past before-quit, such as by app.exit, while it runs. */
function killOnExit(child: ChildProcess) {
  const kill = () => signalGroup(child, "SIGKILL")
  app.on("will-quit", kill)
  process.on("exit", kill)
  child.once("exit", () => {
    app.off("will-quit", kill)
    process.off("exit", kill)
  })
}

/** A backend in attach mode belongs to `just up`, so the shell neither stops it nor watches it exit: DevTools restarts it. */
const attached: Running = { stop: async () => {}, onExit: () => {} }

/**
 * Starts the backend, or attaches to one, and resolves once it is healthy. A backend spawned for a
 * start that fails, or that [signal] calls off because the app is quitting, is stopped first.
 */
async function start(signal: AbortSignal): Promise<Running> {
  // Nothing of an earlier launch may show on this one's failure page, whatever fails first.
  backendLog?.close()
  backendLog = null
  tail = new LogTail(TAIL_LINES)
  current = null
  const resolved = settings()
  tokens = tokensFor(resolved.mode)
  current = resolved
  const url = healthUrl(resolved.port)
  const progress = (elapsed: number) =>
    say(
      `Waiting for the backend at ${url}: ${Math.round(elapsed / 1000)}s${resolved.mode === "attach" ? " (is just up running it?)" : ""}`
    )
  const quitting = () => (signal.aborted ? "the app is quitting" : null)
  if (resolved.mode === "attach") {
    await waitForHealth(url, {
      ...healthWaitFor("attach"),
      failed: quitting,
      progress,
      headers: bearer(tokens.shell),
    })
    return attached
  }
  // There's no other port to fall back to: scripts and AI clients rely on this one.
  const holder = await portWait(resolved.port, {
    signal,
    onWait: () =>
      say(`Waiting for port ${resolved.port}, which a connection holds`),
  })
  if (holder)
    throw new StartupFailure(
      (holder === "connection" ? portHeldFailure : portTakenFailure)(
        resolved.port
      )
    )
  // The bundled PostgreSQL needs a glibc as new as the one it was built on, which Linux alone has.
  if (process.platform === "linux") {
    const glibc = glibcFailure(runtimeGlibc())
    if (glibc) throw new StartupFailure(glibc)
  }
  signal.throwIfAborted()
  const log = new RotatingLog(join(resolved.logDir, "backend.log"))
  backendLog = log
  log.write(
    `--- ${new Date().toISOString()} ${resolved.java} ${javaArgs(resolved).join(" ")}\n`
  )
  const child = spawnBackend(resolved.java, javaArgs(resolved), tokens)
  killOnExit(child)
  // Whatever the backend started goes with it, however it ends: a crash leaves nothing running. The
  // sweep's one owner: stopBackend leaves it to this handler.
  child.once("exit", () => sweepGroup(child))
  capture(child, log, tail)
  const upgrade = new UpgradeWatch()
  child.stdout?.on("data", (chunk: string) => upgrade.push(chunk))
  const ended = closed(child)
  let spawnError: Error | null = null
  let exited: string | null = null
  child.once("error", (error) => (spawnError = error))
  void ended.then(
    () =>
      (exited = `the backend exited (${child.signalCode ?? child.exitCode}) before it was healthy`)
  )
  try {
    await waitForHealth(url, {
      ...healthWaitFor("spawn"),
      failed: () => quitting() ?? (spawnError ? spawnError.message : exited),
      progress,
      headers: bearer(tokens.shell),
      // An upgrade of the data to a new PostgreSQL takes as long as the data is large: the splash
      // says so, and the wait outlasts it while the backend's heartbeats say it runs (skrymer-ai ADR 0038).
      busy: () => {
        const major = upgrade.upgradingTo()
        // An upgrade begun and ended within one health request still holds the deadline off, by when it was last heard.
        return {
          doing:
            major === null
              ? null
              : `Upgrading your data to PostgreSQL ${major}…`,
          lastAt: upgrade.lastHeard(),
        }
      },
      onBusy: (doing) => {
        if (doing) say(doing)
        showSplash(windows.get("splash"), doing)
      },
    })
  } catch (error) {
    await stopBackend(child)
    signal.throwIfAborted()
    if (spawnError)
      throw new StartupFailure(
        javaFailure(resolved.java, spawnError, resolved.bundled)
      )
    const database = databaseFailure(child.exitCode, resolved.dataDir)
    if (database) throw new StartupFailure(database)
    throw error
  }
  say(`The backend is healthy at ${url}`)
  return running(child, stopBackend, ended)
}

const life = lifecycle({ screens, start })

/** Acts on [event] only when it came from the failure page (https://www.electronjs.org/docs/latest/tutorial/security#17-validate-the-sender-of-all-ipc-messages). */
const fromFailure = (event: IpcMainEvent) =>
  fromFailurePage(event, windows.get("failed")?.webContents ?? null)

ipcMain.on(RESTART, (event) => {
  if (!fromFailure(event))
    return say(`Ignored ${RESTART} from outside ${FAILURE_ORIGIN}`)
  say("Restarting")
  void life.restart()
})
ipcMain.on(QUIT, (event) => {
  if (!fromFailure(event))
    return say(`Ignored ${QUIT} from outside ${FAILURE_ORIGIN}`)
  app.quit()
})

/** Acts on [event] only when it came from the API key page, the window open. */
function fromKeyPage(event: IpcMainInvokeEvent, channel: string) {
  if (fromApiKeyPage(event, windows.get("keys")?.webContents ?? null)) return
  say(`Refused ${channel} from outside ${API_KEY_ORIGIN}`)
  throw new Error(`${channel} is answered only for the API key window`)
}

/** The running backend's port, else a failure the API key page shows. */
function backendPort() {
  if (!current) throw new Error("the backend isn't running")
  return current.port
}

ipcMain.handle(STATUS, (event) => {
  fromKeyPage(event, STATUS)
  return apiKeyStatus(backendPort(), tokens.shell)
})
ipcMain.handle(GENERATE, async (event) => {
  fromKeyPage(event, GENERATE)
  const made = await generateApiKey(backendPort(), tokens.shell)
  say(`Generated the API key starting ${made.prefix}`)
  shownKey = made.key
  return made
})
ipcMain.handle(COPY, (event) => {
  fromKeyPage(event, COPY)
  if (shownKey) clipboard.writeText(shownKey)
})

/**
 * Stops the backend before the app quits, whichever way it quits: the app's life hands it over,
 * running or still starting, and the quit waits for it to stop.
 */
function stopOnQuit() {
  let stopping = false
  let stopped = false
  app.on("before-quit", (event) => {
    if (stopped) return
    const backend = life.release()
    if (!backend && !stopping) return
    event.preventDefault()
    if (stopping || !backend) return
    stopping = true
    void backend.stop().finally(() => {
      stopped = true
      app.quit()
    })
  })
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
    process.on(signal, () => app.quit())
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", () => {
    // The main window is hidden until it is ready to show, behind the splash.
    const shown = windows.shown()
    if (!shown) return
    say("A second launch focused the running window")
    if (shown.isMinimized()) shown.restore()
    shown.focus()
  })
  stopOnQuit()
  app.on("window-all-closed", () => app.quit())
  app.whenReady().then(() => {
    harden(session.defaultSession)
    serveApp()
    Menu.setApplicationMenu(
      Menu.buildFromTemplate(
        menuTemplate({
          openApiKey,
          openDesignPage,
          backUp: () => void backups.backUp(),
          restore: () => void backups.restore(),
          mac: process.platform === "darwin",
        })
      )
    )
    return life.launch()
  })
}
