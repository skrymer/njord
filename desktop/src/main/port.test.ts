import { describe, expect, it } from "vitest"

import { BACKEND_PORT } from "./port.ts"

describe("the app's port", () => {
  it("is 47508, which scripts and AI agents have in their URLs", () => {
    // Given the port the app ships with

    // When it is read
    const port = BACKEND_PORT

    // Then it is the one callers already use
    expect(port).toBe(47508)
  })
})
