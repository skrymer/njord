import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import playwright from "eslint-plugin-playwright"
import tailwind from "eslint-plugin-better-tailwindcss"
import testingLibrary from "eslint-plugin-testing-library"
import tseslint from "typescript-eslint"
import vitest from "@vitest/eslint-plugin"
import { defineConfig, globalIgnores } from "eslint/config"
import { spaRules } from "./eslint/desktop-rules.mjs"
import { testRules } from "./eslint/test-rules.mjs"
import { themeRules } from "./eslint/theme-rules.mjs"
import { mswBans } from "./eslint/msw-bans.mjs"

export default defineConfig([
  globalIgnores(["dist", "src/api/generated", ".stryker-tmp"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    // The app reaches the API only through the client generated from the spec (issue #9).
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message:
            "Call the API through the generated client in src/api/generated.",
        },
        {
          name: "XMLHttpRequest",
          message:
            "Call the API through the generated client in src/api/generated.",
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "window",
          property: "fetch",
          message:
            "Call the API through the generated client in src/api/generated.",
        },
        {
          object: "globalThis",
          property: "fetch",
          message:
            "Call the API through the generated client in src/api/generated.",
        },
      ],
    },
  },
  ...mswBans({ generatedHandlers: true }),
  ...spaRules(),
  // The radius steps src/index.css defines.
  ...themeRules({ tailwind, radii: ["sm", "md", "lg", "xl", "2xl"] }),
  ...testRules({ testingLibrary, vitest, playwright, providers: true }),
])
