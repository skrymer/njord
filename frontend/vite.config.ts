import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // API calls go to the backend run locally (./gradlew bootRun).
  server: {
    proxy: {
      "/api/": {
        target: "http://127.0.0.1:47508",
        changeOrigin: true,
        headers: { Authorization: "Bearer dev-ui-token-not-a-secret" },
      },
    },
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    include: ["{src,test}/**/*.{test,spec}.{ts,tsx}"],
  },
})
