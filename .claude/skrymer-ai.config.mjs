import { defineConfig } from 'skrymer-ai'

export default defineConfig({
  stacks: {
    'desktop': { roots: ['desktop'] },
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
})
