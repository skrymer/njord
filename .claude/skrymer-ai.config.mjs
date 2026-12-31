import { defineConfig } from 'skrymer-ai'

export default defineConfig({
  stacks: {
    'desktop': {
      roots: ['desktop'],
      testRunners: {
        // The stack's own command, named here for the tests of scripts/dev-backend.sh, which no stack's root holds.
        'repo-scripts': {
          test: ['pnpm', 'exec', 'vitest', 'run', '-t', '{testPattern}', '--reporter=default', '--reporter=junit', '--outputFile.junit={report}'],
          files: ['scripts/dev-backend.test.ts'],
        },
        // The end-to-end tests, which build and package the app first. On a port of their own, so an open njord keeps
        // its, and two runs side by side each take one.
        'desktop-e2e': {
          test: ['pnpm', 'test:e2e', '-g', '{testTitle}', '--retries=0', '--reporter=list,junit'],
          testName: { form: "the test's own name, on one line, with no file or project name: each window carries njord's icon", unknown: 'No tests found' },
          files: ['e2e/app.spec.ts', 'e2e/greeting.spec.ts', 'e2e/imports.spec.ts'],
          env: { DESKTOP_BACKEND_PORT: process.env.DESKTOP_BACKEND_PORT ?? '47608', PLAYWRIGHT_JUNIT_OUTPUT_FILE: '{report}' },
        },
        // What only an installer lays down, against the AppImage and the deb, built first.
        'desktop-smoke': {
          test: ['bash', '-c', 'pnpm package && pnpm smoke "$@"', 'smoke', '-g', '{testTitle}', '--retries=0', '--reporter=list,junit'],
          testName: { form: "the test's own name, on one line, with no file or project name: the installed app has njord's icon", unknown: 'No tests found' },
          files: ['e2e/installed.spec.ts'],
          env: { DESKTOP_BACKEND_PORT: process.env.DESKTOP_BACKEND_PORT ?? '47608', PLAYWRIGHT_JUNIT_OUTPUT_FILE: '{report}' },
        },
      },
    },
    'kotlin-spring': { roots: ['backend'] },
    'react': { roots: ['frontend'] },
    'web-e2e': { roots: ['frontend'] },
  },
  tdd: {
    // The design page renders the tokens and components for review; it holds no product behaviour.
    // App.test.tsx pins its route and sections.
    // The API client Hey API generates from backend/openapi.json (pnpm generate:api): no hand writes it, and the
    // check fails when it differs from what the spec generates.
    ignore: ['frontend/src/features/design-system/**', 'frontend/src/api/generated/**'],
  },
  signOff: {
    // A small edit here can misread the user's money or lose it, so it always gets the full sign-off: what reads a
    // bank's file, what stores its transactions and adds them up, what backs the data up and restores it, and what
    // runs and upgrades the database that holds it.
    risky: [
      'backend/src/main/kotlin/**/*Importer.kt',
      'backend/src/main/kotlin/io/github/skrymer/njord/accounts/service/Imports.kt',
      'backend/src/main/kotlin/io/github/skrymer/njord/accounts/persistence/JooqImport*.kt',
      'backend/src/main/kotlin/io/github/skrymer/njord/accounts/domain/**',
      'backend/src/main/kotlin/io/github/skrymer/njord/budgeting/**',
      'backend/src/main/kotlin/io/github/skrymer/njord/backup/**',
      'backend/src/main/kotlin/io/github/skrymer/njord/database/**',
    ],
  },
})
