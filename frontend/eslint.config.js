import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import playwright from "eslint-plugin-playwright"
import tailwind from "eslint-plugin-better-tailwindcss"
import { getDefaultSelectors } from "eslint-plugin-better-tailwindcss/defaults"
import testingLibrary from "eslint-plugin-testing-library"
import tseslint from "typescript-eslint"
import vitest from "@vitest/eslint-plugin"
import { defineConfig, globalIgnores } from "eslint/config"
import { spaRules } from "./eslint/desktop-rules.mjs"
import { testRules } from "./eslint/test-rules.mjs"
import { restrictedValues } from "./eslint/restricted-values.mjs"
import { SHADCN_UI, restrictions, themeRules } from "./eslint/theme-rules.mjs"
import { mswBans } from "./eslint/msw-bans.mjs"

/** The radius steps src/index.css defines. */
const RADII = ["sm", "md", "lg", "xl", "2xl"]
/** An arbitrary value in Tailwind's shorthand, which theme-rules.mjs doesn't list. */
const SHORTHAND = {
  pattern: String.raw`[-/]\((?:[a-z-]+:)?--`,
  message:
    "An arbitrary value in Tailwind's shorthand: use a token of the theme by name.",
}

/** The strings a constant or an attribute holds, a map's values included. */
const STRINGS = [{ type: "strings" }, { type: "objectValues" }]
/** Every attribute that passes classes on, such as headingClassName or classNames. */
const CLASS_NAMES = "^(?:.*C|c)lassNames?$"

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
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/zod.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^zod(/|$)",
              message:
                "Import z from @/lib/zod, which keeps Zod from generating code, as the desktop app's Content Security Policy blocks it.",
            },
          ],
        },
      ],
    },
  },
  ...mswBans({ generatedHandlers: true }),
  ...spaRules(),
  ...themeRules({ tailwind, radii: RADII }),
  {
    // What themeRules misses (skrymer-ai#645): a class held in a constant, a map or an attribute
    // other than className, a default or a returned class, and an arbitrary value in the shorthand.
    files: ["src/**/*.{ts,tsx}"],
    ignores: [...SHADCN_UI, "**/*.{test,spec}.{ts,tsx}"],
    plugins: {
      tailwind,
      njord: { rules: { "no-restricted-classes": restrictedValues } },
    },
    settings: {
      "better-tailwindcss": {
        selectors: [
          ...getDefaultSelectors(),
          { kind: "variable", name: ".*", match: STRINGS },
          { kind: "attribute", name: CLASS_NAMES, match: STRINGS },
        ],
      },
    },
    rules: {
      "tailwind/no-restricted-classes": ["error", { restrict: [SHORTHAND] }],
      "njord/no-restricted-classes": [
        "error",
        { restrict: [...restrictions(RADII), SHORTHAND] },
      ],
    },
  },
  ...testRules({ testingLibrary, vitest, playwright, providers: true }),
])
