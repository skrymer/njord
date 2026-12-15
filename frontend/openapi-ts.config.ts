import { defineConfig } from "@hey-api/openapi-ts"

// The API client, its TanStack Query helpers and the MSW handler factories, generated from the
// backend's committed OpenAPI description (pnpm generate:api). The output is committed, and the
// check regenerates it and fails on a difference, so a contract change breaks the type check.
export default defineConfig({
  input: "../backend/openapi.json",
  output: { path: "src/api/generated" },
  plugins: [
    {
      name: "@hey-api/client-fetch",
      runtimeConfigPath: "./src/api/client-config",
    },
    "@hey-api/typescript",
    "@hey-api/sdk",
    "@tanstack/react-query",
    "msw",
  ],
})
