import { once } from "node:events"
import { createServer } from "node:net"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import type { ViteDevServer } from "vite"
import { defineConfig } from "vitest/config"
import { DEV_PORT } from "./dev-port.ts"

// One zone for every test run, the user's, so a time the screen shows in local time reads the same on any machine.
// Set on the process that loads this config, so every runner's workers inherit it, Stryker's included.
process.env.TZ = "Australia/Sydney"

/** sonner injects its styles as it is imported, with no way to give them the page's nonce: the app loads its stylesheet instead. */
const sonnerWithoutInjection = {
  name: "sonner-without-injection",
  transform(code: string, id: string) {
    if (!/[\\/]sonner[\\/]dist[\\/]index\.mjs/.test(id)) return
    return code.replace(/^__insertCSS\(.*\);?$/m, "")
  },
}

/** The ports this process's dev servers listen on, kept on the process, as a restart loads this file anew. */
const listening: Set<number> = ((
  process as { devServerPorts?: Set<number> }
).devServerPorts ??= new Set())

/**
 * Fails the dev server when another program holds its port on either of localhost's addresses, as a browser may look
 * at the one Vite doesn't listen on, which `strictPort` misses. A runner's server, Vitest's, listens on no port.
 */
const heldPortFails = {
  name: "held-port-fails",
  async configureServer({ httpServer, config }: ViteDevServer) {
    if (!httpServer) return
    const { port } = config.server
    httpServer.once("listening", () => listening.add(port))
    httpServer.once("close", () => listening.delete(port))
    // A restart sets the new server up while the old one still listens.
    if (listening.has(port)) return
    for (const address of ["127.0.0.1", "::1"]) await probe(port, address)
  },
}

/** Fails when another program holds [port] on [address]. */
async function probe(port: number, address: string) {
  const server = createServer().listen(port, address)
  try {
    await once(server, "listening")
  } catch (error) {
    // Any other failure is a machine without IPv6, where nothing can hold the port there.
    if ((error as NodeJS.ErrnoException).code === "EADDRINUSE")
      throw new Error(`Port ${port} is already in use`, { cause: error })
    return
  }
  server.close()
  await once(server, "close")
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [sonnerWithoutInjection, heldPortFails, react(), tailwindcss()],
  // A held port fails the dev server rather than moving it, as Playwright would test what holds it.
  server: {
    port: DEV_PORT,
    strictPort: true,
    // API calls go to the backend run locally (./gradlew bootRun).
    proxy: {
      "/api/": {
        target: "http://127.0.0.1:47508",
        changeOrigin: true,
        headers: { Authorization: "Bearer dev-ui-token-not-a-secret" },
      },
    },
  },
  resolve: {
    alias: [
      { find: "@", replacement: resolve(import.meta.dirname, "./src") },
      // shadcn's components import cn from the package; this hands them the one that knows the
      // theme's type steps. Exact match only, so cn/config still reaches the package.
      {
        find: /^cn$/,
        replacement: resolve(import.meta.dirname, "./src/lib/utils.ts"),
      },
    ],
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    include: ["{src,test}/**/*.{test,spec}.{ts,tsx}"],
  },
})
