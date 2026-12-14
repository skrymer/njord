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
    ignore: ['frontend/src/features/design-system/**'],
  },
})
