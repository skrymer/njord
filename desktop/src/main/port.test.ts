import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { BACKEND_PORT, DEV_PORT } from "./port.ts"

/** What [file], from the repo's top, holds in [pattern]'s group. */
const read = (file: string, pattern: RegExp) =>
  pattern.exec(
    readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8")
  )?.[1]

describe("the app's port", () => {
  it("is 47508, which scripts and AI agents have in their URLs", () => {
    // Given the port the app ships with

    // When it is read
    const port = BACKEND_PORT

    // Then it is the one callers already use
    expect(port).toBe(47508)
  })
})

describe("the dev server's port", () => {
  it("is the same in the frontend, its browser tests, the backend's dev origins and the shell", () => {
    // Given the port each of them names, as none can import another's

    // When they are read
    const ports = {
      frontend: read("frontend/dev-port.ts", /DEV_PORT = (\d+)/),
      browserTests: read(
        "frontend/e2e/support/network.ts",
        /route\("http:\/\/localhost:(\d+)\//
      ),
      backend: read(
        "backend/src/main/resources/config/application-dev.properties",
        /^app\.local-api\.allowed-origins=.*http:\/\/localhost:(\d+)$/m
      ),
    }

    // Then all are the one the shell opens
    const shell = String(DEV_PORT)
    expect(ports).toEqual({
      frontend: shell,
      browserTests: shell,
      backend: shell,
    })
  })
})
