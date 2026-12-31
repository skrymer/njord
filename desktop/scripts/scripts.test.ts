import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { onDisplay } from "./display.ts"
import { sandboxArgs } from "./sandbox.ts"
import { SHUTDOWN_GRACE_MS } from "../src/main/backend.ts"
import { FAILURE_URL, launchSpec, MAIN_URL } from "./launch.ts"

describe("the sandbox", () => {
  it("is turned off only on a Linux machine that restricts user namespaces and has no setuid helper, never on CI", () => {
    // Given a restricted Linux machine without the helper, the same with it, the same on CI, and a Mac
    const restricted = {
      platform: "linux" as const,
      ci: false,
      restricted: true,
      helper: false,
    }

    // When the flags for each are worked out
    const flags = [
      restricted,
      { ...restricted, helper: true },
      { ...restricted, ci: true },
      { ...restricted, platform: "darwin" as const },
    ].map(sandboxArgs)

    // Then only the first runs without the sandbox
    expect(flags).toEqual([["--no-sandbox"], [], [], []])
  })
})

describe("the end-to-end run", () => {
  it("runs under a virtual X server on Linux, whatever display the machine has, and never on a Mac", () => {
    // Given a command, and Linux with no display, with X, with Wayland, and a Mac with none
    const command = ["pnpm", "exec", "playwright", "test"]
    const linux = { platform: "linux" as const, xvfb: true }

    // When it is put on a display on each
    const [bare, x, wayland, mac] = [
      { ...linux, env: {} },
      { ...linux, env: { DISPLAY: ":0" } },
      { ...linux, env: { WAYLAND_DISPLAY: "wayland-0" } },
      { platform: "darwin" as const, xvfb: false, env: {} },
    ].map((machine) => onDisplay(command, machine))

    // Then Linux gets xvfb-run, in a session that isn't Wayland's, where Electron would leave it, and the Mac runs it as it is
    const virtual = [
      "env",
      "XDG_SESSION_TYPE=x11",
      "bash",
      "-c",
      expect.stringContaining('. xvfb-run "$@"'),
      "xvfb-run",
      "--auto-servernum",
      ...command,
    ]
    expect([bare, x, wayland]).toEqual([virtual, virtual, virtual])
    expect(mac).toEqual(command)
  })

  it("runs on the machine's own display when DESKTOP_E2E_DISPLAY asks for the real one", () => {
    // Given a command, and Linux with a display and xvfb-run, asked for the real display
    const command = ["pnpm", "exec", "playwright", "test"]
    const machine = {
      platform: "linux" as const,
      xvfb: true,
      env: { DISPLAY: ":0", DESKTOP_E2E_DISPLAY: "real" },
    }

    // When it is put on a display
    const put = onDisplay(command, machine)

    // Then it runs as it is
    expect(put).toEqual(command)
  })

  it("runs on the machine's own display where xvfb-run isn't installed", () => {
    // Given a command, and Linux without xvfb-run, with X, with Wayland and with no display
    const command = ["pnpm", "exec", "playwright", "test"]
    const linux = { platform: "linux" as const, xvfb: false }

    // When it is put on a display on each
    const [x, wayland, bare] = [
      { ...linux, env: { DISPLAY: ":0" } },
      { ...linux, env: { WAYLAND_DISPLAY: "wayland-0" } },
      { ...linux, env: {} },
    ].map((machine) => onDisplay(command, machine))

    // Then it runs as it is where there is a display, and asks for xvfb-run where there is none, which fails by its name
    expect([x, wayland]).toEqual([command, command])
    expect(bare).toContain("xvfb-run")
  })

  /**
   * What `pnpm test:e2e` prints on a machine with the X [display], [ci] or not, and [programs],
   * stand-ins that run their script in [scripts], or print the command they were started by. It
   * drives an app already built, so it builds nothing.
   */
  const testE2e = (
    programs: string[],
    scripts: Record<string, string> = {},
    display = ":0",
    ci = false
  ) => {
    const bin = mkdtempSync(join(tmpdir(), "e2e-run-"))
    for (const tool of ["env", "bash", "setsid", "sleep", "ps"]) {
      const found = spawnSync("sh", ["-c", `command -v ${tool}`])
      symlinkSync(found.stdout.toString().trim(), join(bin, tool))
    }
    for (const name of programs)
      writeFileSync(
        join(bin, name),
        `#!/bin/sh\n${scripts[name] ?? `echo "${name} $*"`}\n`,
        { mode: 0o755 }
      )
    const ran = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "e2e.ts")],
      {
        encoding: "utf8",
        env: {
          PATH: bin,
          DISPLAY: display,
          DESKTOP_E2E_EXECUTABLE: "/app",
          ...(ci && { CI: "true" }),
        },
      }
    )
    rmSync(bin, { recursive: true })
    return ran.stdout
  }

  it.runIf(process.platform === "linux")(
    "looks for xvfb-run on the machine it runs on",
    () => {
      // Given a machine with xvfb-run and one without it
      // When the end-to-end tests are run on each
      const printed = [["xvfb-run", "pnpm"], ["pnpm"]].map((programs) =>
        testE2e(programs)
      )

      // Then the first starts them through xvfb-run, and the second as they are
      expect(printed).toEqual([
        expect.stringMatching(/^xvfb-run --auto-servernum pnpm exec /m),
        expect.stringMatching(/^pnpm exec /m),
      ])
    }
  )

  it.runIf(process.platform === "linux")(
    "says how to see it when it runs where no one can",
    () => {
      // Given a machine with xvfb-run and one without it
      // When the end-to-end tests are run on each
      const printed = [["xvfb-run", "pnpm"], ["pnpm"]].map((programs) =>
        testE2e(programs)
      )

      // Then only the first, on a virtual display, names the setting for the machine's own
      expect(
        printed.map((text) => text.includes("DESKTOP_E2E_DISPLAY=real"))
      ).toEqual([true, false])
    }
  )

  it.runIf(process.platform === "linux")(
    "installs xprop, which reads a window's icon, on CI alone, and only where it is missing",
    () => {
      // Given CI without xprop, CI with it, and a developer's machine without it
      const machines = [
        { programs: ["sudo", "pnpm"], ci: true },
        { programs: ["sudo", "pnpm", "xprop"], ci: true },
        { programs: ["sudo", "pnpm"], ci: false },
      ]

      // When the end-to-end tests are run on each
      const printed = machines.map(({ programs, ci }) =>
        testE2e(programs, {}, ":0", ci)
      )

      // Then only the first installs the package that holds it, before the tests start
      expect(printed[0]).toMatch(
        /^sudo apt-get install .*x11-utils\npnpm exec /m
      )
      expect(printed.map((text) => text.includes("sudo"))).toEqual([
        true,
        false,
        false,
      ])
    }
  )

  it.runIf(process.platform === "linux")(
    "lets xvfb-run stop its display when the run is stopped",
    () => {
      // Given an xvfb-run that stops its display as it exits, as the real one does, and is stopped once the display is up
      const scripts = {
        "xvfb-run": `[ "$1" = --help ] && exit\ntrap 'kill $!' EXIT\n(exec Xvfb $$) &\nsleep 1`,
        Xvfb: `echo "display up"\nkill -TERM $1\nsleep 1\necho "display still up"`,
      }

      // When the end-to-end tests are run
      const printed = testE2e(["xvfb-run", "Xvfb"], scripts)

      // Then its display is gone
      expect(printed).toContain("display up")
      expect(printed).not.toContain("display still up")
    }
  )

  it.runIf(process.platform === "linux")(
    "keeps the display up on Ctrl-C, while the app quits",
    () => {
      // Given an xvfb-run and a display that each name their process group, which a Ctrl-C reaches whole
      const group = "$(ps -o pgid= -p $$)"
      const scripts = {
        "xvfb-run": `[ "$1" = --help ] && exit\necho "run in ${group}"\n(exec Xvfb) &\nwait`,
        Xvfb: `echo "display in ${group}"`,
      }

      // When the end-to-end tests are run
      const printed = testE2e(["xvfb-run", "Xvfb"], scripts)

      // Then the display is in another group than the run
      const run = /^run in +(\d+)$/m.exec(printed)?.[1]
      const display = /^display in +(\d+)$/m.exec(printed)?.[1]
      expect(run).toBeDefined()
      expect(display).toBeDefined()
      expect(display).not.toBe(run)
    }
  )

  it.runIf(process.platform === "linux")(
    "names no virtual display where there is no xvfb-run to make one",
    () => {
      // Given a machine with neither a display nor xvfb-run
      // When the end-to-end tests are run
      const printed = testE2e(["pnpm"], {}, "")

      // Then nothing says they are on a virtual display
      expect(printed).toContain("Driving /app")
      expect(printed).not.toContain("virtual display")
    }
  )
})

describe("the launch the verify engine starts the app through", () => {
  const root = mkdtempSync(join(tmpdir(), "launch-"))
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "shop-desktop" })
  )
  const machine = (restricted: boolean) => () => ({
    platform: "linux" as const,
    ci: false,
    restricted,
    helper: false,
  })
  const base = {
    root,
    platform: "linux" as const,
    env: {},
    electron: "/electron",
    realpath: (path: string) => path,
  }

  it("builds every part, then runs the built app on Electron spawning its backend, with the sandbox off only where it can't start", () => {
    // Given the unpackaged app on a restricted machine and on one that isn't
    // When each launch is worked out
    const restricted = launchSpec({
      ...base,
      packaged: false,
      machine: machine(true),
    })
    const free = launchSpec({
      ...base,
      packaged: false,
      machine: machine(false),
    })

    // Then both build every part and run Electron on the root in spawn mode, only the first without the sandbox, naming the main and failure windows
    expect(restricted).toEqual({
      build: [["node", "scripts/build-all.ts"]],
      executablePath: "/electron",
      args: ["--no-sandbox", root],
      env: { DESKTOP_BACKEND: "spawn" },
      mainUrl: MAIN_URL,
      failureUrl: FAILURE_URL,
      shutdownMs: SHUTDOWN_GRACE_MS + 20_000,
    })
    expect(free.args).toEqual([root])
  })

  it("gives the app as long to quit as its backend gets to stop, with time for Electron after", () => {
    // Given the unpackaged and the packaged app
    // When each launch is worked out
    const launches = [false, true].map((packaged) =>
      launchSpec({ ...base, packaged, machine: machine(false) })
    )

    // Then each lets the app quit within the backend's grace and 20s more
    for (const launch of launches)
      expect(launch.shutdownMs).toBe(SHUTDOWN_GRACE_MS + 20_000)
  })

  it("packs the packaged app into dist/ first, or drives DESKTOP_E2E_EXECUTABLE's as it is", () => {
    // Given the packaged app on Linux, packed here or installed
    // When each launch is worked out
    const packed = launchSpec({
      ...base,
      packaged: true,
      machine: machine(false),
    })
    const installed = launchSpec({
      ...base,
      packaged: true,
      env: { DESKTOP_E2E_EXECUTABLE: "/opt/shop/shop" },
      machine: machine(false),
    })

    // Then the first packs and runs dist/'s executable, and the second builds nothing
    expect(packed.build).toEqual([["node", "scripts/package.ts", "--dir"]])
    expect(packed.executablePath).toBe(
      join(root, "dist", "linux-unpacked", "shop-desktop")
    )
    expect(packed.env).toEqual({})
    expect(installed.build).toEqual([])
    expect(installed.executablePath).toBe("/opt/shop/shop")
  })

  it("refuses the packaged app off Linux, where it isn't packaged", () => {
    // Given a Mac
    // When the packaged launch is worked out
    const launch = () =>
      launchSpec({
        ...base,
        platform: "darwin",
        packaged: true,
        machine: machine(false),
      })

    // Then it says to drive the unpackaged app instead
    expect(launch).toThrow(/packaged for Linux only/)
  })
})
