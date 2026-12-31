import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { UNPACKED } from "../scripts/installers.ts"
import { packageName } from "../scripts/packaged.ts"
import { expect, root, subject, test } from "./support/app.ts"

// What only an installer lays down, so it runs against the ones `pnpm smoke` unpacks or installs.

test("the installed app has njord's icon for the launcher and the dock, at every size they ask for", () => {
  const folder = subject.packaged ? dirname(subject.executable) : ""
  test.skip(
    ["", join(root, UNPACKED)].includes(folder),
    "an app unpacked from no installer has no launcher icon"
  )
  // Given the icons its installer lays down: in the system's folder for an app installed in /opt, else
  // in the folder it was unpacked to, never another install's
  const above = (path: string): string[] =>
    dirname(path) === path ? [] : [path, ...above(dirname(path))]
  const icons =
    (folder.startsWith("/opt/") ? ["/"] : above(folder))
      .map((at) => join(at, "usr", "share", "icons", "hicolor"))
      .find((at) => existsSync(at)) ?? ""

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
