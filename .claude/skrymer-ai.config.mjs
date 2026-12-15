import { defineConfig } from 'skrymer-ai'

export default defineConfig({
  stacks: {
    'desktop': { roots: ['desktop'] },
    'kotlin-spring': { roots: ['backend'] },
    'react': { roots: ['frontend'] },
    'web-e2e': {
      roots: ['frontend'],
      // The SPA's own dev server, which the walk-through drives; no screen calls the backend yet.
      // Desktop only, in the Electron shell (DESIGN.md): no phone target.
      verify: {
        targets: { desktop: [1440, 900] },
        dev: { run: ['pnpm', 'dev'], ready: /Local:\s+(http\S+)/, port: 5173 },
      },
    },
  },
  tdd: {
    // The design page renders the tokens and components for review; it holds no product behaviour.
    // App.test.tsx pins its route and sections.
    ignore: ['frontend/src/features/design-system/**'],
  },
})
