import { once } from "node:events"
import { createServer as createHolder, type AddressInfo } from "node:net"

import { createLogger, createServer } from "vite"

describe("the dev server", () => {
  it.each(["127.0.0.1", "::1"])(
    "stops with an error when another program holds its port on %s",
    async (host) => {
      // Given a program listening on the port
      const holder = createHolder().listen(0, host)
      await once(holder, "listening")
      const { port } = holder.address() as AddressInfo

      // When the dev server starts there, as vite.config.ts sets it up
      const start = async () => {
        const vite = await createServer({
          server: { port },
          logLevel: "silent",
        })
        try {
          await vite.listen()
        } finally {
          await vite.close()
        }
      }
      const started = await start().then(
        () => "started",
        (error: Error) => error.message
      )
      holder.close()

      // Then it says the port is taken, and doesn't start
      expect(started).toBe(`Port ${port} is already in use`)
    }
  )

  it("restarts on the port it holds itself, on every address", async () => {
    // Given the dev server listening on every address, as `pnpm dev --host` starts it
    const holder = createHolder().listen(0)
    await once(holder, "listening")
    const { port } = holder.address() as AddressInfo
    holder.close()
    await once(holder, "close")
    const errors: string[] = []
    const customLogger = createLogger("silent")
    customLogger.error = (message) => errors.push(message)
    const vite = await createServer({
      server: { port, host: true },
      customLogger,
    })
    await vite.listen()

    // When it restarts twice, as it does each time vite.config.ts is saved
    await vite.restart()
    await vite.restart()
    await vite.close()

    // Then nothing went wrong
    expect(errors).toEqual([])
  })
})
