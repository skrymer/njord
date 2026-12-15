import { defineConfig } from 'skrymer-ai'

export default defineConfig({
  stacks: {
    'desktop': { roots: ['desktop'] },
    'kotlin-spring': { roots: ['backend'] },
    'react': { roots: ['frontend'] },
    'web-e2e': {
      roots: ['frontend'],
      // The SPA's own dev server, which the walk-through drives, proxying /api to the backend run from
      // source under the dev profile, which the stack brings up first.
      // Desktop only, in the Electron shell (DESIGN.md): no phone target.
      verify: {
        targets: { desktop: [1440, 900] },
        stack: { up: ['sh', 'scripts/dev-backend.sh', 'up'], down: ['sh', 'scripts/dev-backend.sh', 'down'] },
        dev: { run: ['pnpm', 'dev'], ready: /Local:\s+(http\S+)/, port: 5173 },
      },
    },
  },
  tdd: {
    // The design page renders the tokens and components for review; it holds no product behaviour.
    // App.test.tsx pins its route and sections.
    // The API client Hey API generates from backend/openapi.json (pnpm generate:api): no hand writes it, and the
    // check fails when it differs from what the spec generates.
    ignore: ['frontend/src/features/design-system/**', 'frontend/src/api/generated/**'],
  },
})
