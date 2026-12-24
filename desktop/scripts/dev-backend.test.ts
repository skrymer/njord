import { spawn } from "node:child_process"
import { once } from "node:events"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

const SCRIPT = join(import.meta.dirname, "../../scripts/dev-backend.sh")

/**
 * The script in a project whose Gradle starts a stand-in for the backend, in a session of its own as
 * Gradle's daemon is. It answers on its port once `answers` is there, and the script's waits are short.
 */
function project() {
  const root = mkdtempSync(join(tmpdir(), "dev-backend-"))
  const at = (...path: string[]) => join(root, ...path)
  const program = (path: string, body: string) =>
    writeFileSync(at(path), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  for (const folder of ["scripts", "backend", "bin"]) mkdirSync(at(folder))
  copyFileSync(SCRIPT, at("scripts/dev-backend.sh"))
  program("bin/curl", `[ -e "${at("answers")}" ]`)
  program("bin/sleep", "exec /bin/sleep 0.01")
  program("backend/gradlew", `setsid sh "${at("backend/app")}" &\nwait`)
  program(
    "backend/app",
    `mkdir -p "$APP_DATA_DIR"\necho $$ >"${at("app.pid")}"\nexec tail -f /dev/null`
  )
  return {
    root,
    program,
    data: at("backend/build/dev-backend-data"),
    appPid: () => Number(readFileSync(at("app.pid"), "utf8")),
    started: () => vi.waitFor(() => readFileSync(at("app.pid"), "utf8").trim()),
    script: (command: string) =>
      spawn("sh", [at("scripts/dev-backend.sh"), command], {
        detached: true,
        stdio: "ignore",
        env: { ...process.env, PATH: `${at("bin")}:${process.env.PATH}` },
      }),
  }
}

const running = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

describe("the backend run from source", () => {
  const projects: ReturnType<typeof project>[] = []
  const given = () => {
    const made = project()
    projects.push(made)
    return made
  }
  afterEach(() => {
    for (const { root, appPid } of projects.splice(0)) {
      if (running(appPid())) process.kill(appPid(), "SIGKILL")
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("is stopped and its database deleted when its run is stopped while it still starts", async () => {
    // Given a run whose backend has made its database but doesn't answer yet
    const backend = given()
    const run = backend.script("run")
    await backend.started()

    // When the run is stopped as Playwright stops its web server, through its process group
    process.kill(-run.pid!, "SIGTERM")
    await once(run, "exit")

    // Then neither the backend nor its database is left
    expect({
      running: running(backend.appPid()),
      database: existsSync(backend.data),
    }).toEqual({ running: false, database: false })
  })

  it("keeps its database when another start is tried while it still starts", async () => {
    // Given a run whose backend has a row in its database but doesn't answer yet
    const backend = given()
    backend.script("run")
    await backend.started()
    const row = join(backend.data, "row")
    writeFileSync(row, "")

    // When another start is tried
    await once(backend.script("up"), "exit")

    // Then the row is still there
    expect(existsSync(row)).toBe(true)
  })

  it("starts when a killed run's process number has since gone to another program", async () => {
    // Given the number a killed run left, which is now this test's own process
    const backend = given()
    mkdirSync(join(backend.root, "backend/build"))
    writeFileSync(
      join(backend.root, "backend/build/dev-backend.pid"),
      `${process.pid}\n`
    )

    // When a backend is started
    const run = backend.script("run")

    // Then it starts
    await expect(backend.started()).resolves.toMatch(/^\d+$/)
    process.kill(-run.pid!, "SIGTERM")
    await once(run, "exit")
  })

  it("is killed before its database is deleted when it doesn't stop within the wait", async () => {
    // Given a run whose backend ignores being asked to stop
    const backend = given()
    backend.program(
      "backend/app",
      `trap '' TERM\n${readFileSync(join(backend.root, "backend/app"), "utf8")}`
    )
    const run = backend.script("run")
    await backend.started()

    // When the run is stopped
    process.kill(-run.pid!, "SIGTERM")
    await once(run, "exit")

    // Then neither the backend nor its database is left
    expect({
      running: running(backend.appPid()),
      database: existsSync(backend.data),
    }).toEqual({ running: false, database: false })
  })
})
