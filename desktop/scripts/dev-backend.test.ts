import { spawn } from "node:child_process"
import { once } from "node:events"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { alive, kill } from "../e2e/support/alive.ts"

const SCRIPT = join(import.meta.dirname, "../../scripts/dev-backend.sh")

/**
 * The script in a project whose Gradle starts a stand-in for the backend, in a session of its own as
 * Gradle's daemon is. It never answers on its port, and the script's waits are short.
 */
function project() {
  const root = mkdtempSync(join(tmpdir(), "dev-backend-"))
  const at = (...path: string[]) => join(root, ...path)
  const program = (path: string, body: string) =>
    writeFileSync(at(path), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  for (const folder of ["scripts", "backend", "bin"]) mkdirSync(at(folder))
  copyFileSync(SCRIPT, at("scripts/dev-backend.sh"))
  program("bin/curl", "exit 1")
  program("bin/sleep", "exec /bin/sleep 0.01")
  program(
    "backend/gradlew",
    `echo $$ >>"${at("gradle.pid")}"\nsetsid sh "${at("backend/app")}" &\nwait`
  )
  program(
    "backend/app",
    `mkdir -p "$APP_DATA_DIR"\necho $$ >>"${at("app.pid")}"\nexec tail -f /dev/null`
  )
  return {
    root,
    program,
    data: at("backend/build/dev-backend-data"),
    appPid: () => Number.parseInt(readFileSync(at("app.pid"), "utf8")),
    /**
     * Every process a stand-in recorded, a line each in its `<name>.pid`, a second start's included;
     * never 0, which is this test's own group.
     */
    pids: () =>
      readdirSync(root)
        .filter((name) => name.endsWith(".pid"))
        .flatMap((name) => readFileSync(at(name), "utf8").split("\n"))
        .map(Number)
        .filter((pid) => pid > 0),
    started: () =>
      vi.waitFor(() => {
        const pid = readFileSync(at("app.pid"), "utf8").trim()
        if (!pid) throw new Error("the number isn't written yet")
        return pid
      }),
    /** Runs the script, by the project's own path or by [path], with [env] added to its environment. */
    script: (command: string, { path = root, env = {} } = {}) =>
      spawn("sh", [join(path, "scripts/dev-backend.sh"), command], {
        detached: true,
        stdio: "ignore",
        env: {
          ...process.env,
          PATH: `${at("bin")}:${process.env.PATH}`,
          ...env,
        },
      }),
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
    for (const { root, pids } of projects.splice(0)) {
      for (const pid of pids()) kill(pid)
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
      running: alive(backend.appPid()),
      database: existsSync(backend.data),
    }).toEqual({ running: false, database: false })
  })

  it("is stopped and its database deleted when the terminal of its run is closed", async () => {
    // Given a run whose backend has made its database but doesn't answer yet
    const backend = given()
    const run = backend.script("run")
    await backend.started()

    // When its terminal is closed, which hangs up on the run's process group
    process.kill(-run.pid!, "SIGHUP")
    await once(run, "exit")

    // Then neither the backend nor its database is left
    expect({
      running: alive(backend.appPid()),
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

  it("is stopped through another path to the project than the one it was started by", async () => {
    // Given a run started through a link to its project
    const backend = given()
    const link = join(backend.root, "link")
    symlinkSync(backend.root, link)
    const ended = once(backend.script("run", { path: link }), "exit")
    await backend.started()

    // When it is taken down through the project's own path
    await once(backend.script("down"), "exit")

    // Then the backend is gone
    expect(alive(backend.appPid())).toBe(false)
    await ended
  })

  it("has its database deleted by a caller whose own data folder is set to it", async () => {
    // Given the database a killed run left
    const backend = given()
    mkdirSync(backend.data, { recursive: true })

    // When it is taken down from an environment that names it as the app's data folder
    const env = { APP_DATA_DIR: backend.data }
    await once(backend.script("down", { env }), "exit")

    // Then it is gone
    expect(existsSync(backend.data)).toBe(false)
  })

  it("leaves a program alone that runs on a folder whose path only begins with its database's", async () => {
    // Given a program on such a folder
    const backend = given()
    const other = spawn("tail", ["-f", "/dev/null"], {
      env: { ...process.env, DEV_BACKEND: `${backend.data}-other` },
    })

    // When the backend is taken down
    await once(backend.script("down"), "exit")

    // Then the program still runs
    expect(alive(other.pid!)).toBe(true)
    other.kill()
  })

  it("is stopped and its database deleted when its run is told to stop a second time before it is done", async () => {
    // Given a run whose backend takes a while to stop, and says when it was asked to
    const backend = given()
    const asked = join(backend.root, "asked")
    backend.program(
      "backend/app",
      `trap 'echo >"${asked}"' TERM
mkdir -p "$APP_DATA_DIR"
echo $$ >>"${join(backend.root, "app.pid")}"
while :; do /bin/sleep 0.01; done`
    )
    const run = backend.script("run")
    await backend.started()

    // When the run is stopped, and again while it waits for the backend
    process.kill(-run.pid!, "SIGTERM")
    await vi.waitFor(() => readFileSync(asked), { interval: 5 })
    process.kill(-run.pid!, "SIGTERM")
    await once(run, "exit")

    // Then neither the backend nor its database is left
    expect({
      running: alive(backend.appPid()),
      database: existsSync(backend.data),
    }).toEqual({ running: false, database: false })
  })

  it("is stopped with a process it only starts once it has been asked to stop", async () => {
    // Given a run whose backend starts one more process when it is asked to stop, and leaves it behind
    const backend = given()
    const late = join(backend.root, "late.pid")
    backend.program(
      "backend/app",
      `trap 'tail -f /dev/null & echo $! >"${late}"; exit' TERM
echo $$ >>"${join(backend.root, "app.pid")}"
while :; do /bin/sleep 0.01; done`
    )
    const run = backend.script("run")
    await backend.started()

    // When the run is stopped
    process.kill(-run.pid!, "SIGTERM")
    await once(run, "exit")

    // Then that process is gone too
    expect(alive(Number(readFileSync(late, "utf8")))).toBe(false)
  })

  it("is stopped with a process whose parent ends while the script reads which ones run", async () => {
    // Given a run whose backend, asked to stop, waits until /proc is listed, starts one more process and ends
    const backend = given()
    const file = (name: string) => join(backend.root, name)
    backend.program(
      "backend/app",
      `trap 'echo >"${file("asked")}"
until [ -e "${file("listed")}" ]; do /bin/sleep 0.005; done
tail -f /dev/null & echo $! >"${file("late.pid")}"; exit' TERM
echo $$ >>"${file("app.pid")}"
while :; do /bin/sleep 0.01; done`
    )
    // The shell has listed /proc before it runs grep. Once only that backend is left to find, this one reads
    // when it has ended, and notes what it found. By KILL, as what the script starts while it stops ignores TERM.
    backend.program(
      "bin/grep",
      `if [ ! -e "${file("asked")}" ] || kill -0 "$(cat "${file("gradle.pid")}")"; then
  exec /usr/bin/grep "$@"
fi
echo >"${file("listed")}"
timeout -s KILL 2 tail --pid="$(cat "${file("app.pid")}")" -s 0.005 -f /dev/null
found=$(/usr/bin/grep "$@")
echo "\${found:-none}" >>"${file("found")}"
echo "$found"`
    )
    const run = backend.script("run")
    await backend.started()

    // When the run is stopped
    process.kill(-run.pid!, "SIGTERM")
    await once(run, "exit")

    // Then a first look finds nothing, a second finds that process, and it is gone too
    const late = Number(readFileSync(file("late.pid"), "utf8"))
    const found = readFileSync(file("found"), "utf8").split("\n").slice(0, 2)
    expect({ found, running: alive(late) }).toEqual({
      found: ["none", `/proc/${late}/environ`],
      running: false,
    })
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
      running: alive(backend.appPid()),
      database: existsSync(backend.data),
    }).toEqual({ running: false, database: false })
  })
})
