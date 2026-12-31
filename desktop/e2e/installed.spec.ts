import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { packageName } from "../scripts/packaged.ts"
import { expect, mainWindow, root, subject, test } from "./support/app.ts"

// What only an installer lays down, so it runs against the ones `pnpm smoke` unpacks or installs.
test.skip(
  !process.env.DESKTOP_E2E_INSTALLER,
  "only an app an installer laid down has a launcher entry and its icons: run pnpm smoke"
)

/**
 * [paths]'s first that exists where the installer laid its files down: in the system's folders for an app
 * installed in /opt, else in the folder it was unpacked to, never another install's.
 */
function laidDown(...paths: string[]): string {
  const folder = subject.packaged ? dirname(subject.executable) : ""
  const above = (path: string): string[] =>
    dirname(path) === path ? [] : [path, ...above(dirname(path))]
  const found = (folder.startsWith("/opt/") ? ["/"] : above(folder))
    .flatMap((at) => paths.map((path) => join(at, path)))
    .find((path) => existsSync(path))
  if (!found) throw new Error(`the installer laid down no ${paths.join(", ")}`)
  return found
}

test("the installed app has njord's icon for the launcher and the dock, at every size they ask for", () => {
  // Given the icons its installer lays down
  const icons = laidDown("usr/share/icons/hicolor")

  // When the sizes that hold njord's own picture are listed
  const sizes = [16, 32, 48, 64, 128, 256, 512]
  const installed = sizes.filter((size) => {
    const name = `${size}x${size}`
    const file = join(icons, name, "apps", `${packageName(root)}.png`)
    const own = join(root, "build-resources", "icons", `${name}.png`)
    return existsSync(file) && readFileSync(file).equals(readFileSync(own))
  })

  // Then they are all there, from a list's to a launcher's
  expect(installed).toEqual(sizes)
})

test("the dock knows the installed app's window as its launcher entry's, whose icon it then shows", async ({
  app,
}) => {
  test.skip(
    process.env.XDG_SESSION_TYPE !== "x11" ||
      (!process.env.CI && Boolean(spawnSync("xprop", ["-version"]).error)),
    "a window's class is read from an X server, with xprop, which CI must have"
  )
  // Given the launcher entry its installer lays down, and the app's main window
  const file = `${packageName(root)}.desktop`
  const entry = readFileSync(
    laidDown(join("usr/share/applications", file), file),
    "utf8"
  )
  await mainWindow(app)

  // When the class the X server holds for the window is read
  const id = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.getNativeWindowHandle().readUInt32LE()
  )
  const held = execFileSync("xprop", ["-id", `${id}`, "WM_CLASS"], {
    encoding: "utf8",
  })

  // Then it is the one the entry names, and the entry's icon is njord's
  const [, named] = /^StartupWMClass=(.+)$/m.exec(entry)!
  expect(held).toContain(`"${named}"`)
  expect(entry).toMatch(new RegExp(`^Icon=${packageName(root)}$`, "m"))
})
