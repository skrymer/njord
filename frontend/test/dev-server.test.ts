import { once } from "node:events"
import { createServer as createHolder, type AddressInfo } from "node:net"

import { createServer } from "vite"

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
})
