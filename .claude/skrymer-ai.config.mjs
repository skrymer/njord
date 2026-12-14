import { defineConfig } from 'skrymer-ai'

export default defineConfig({
  stacks: {
    'desktop': { roots: ['desktop'] },
    'kotlin-spring': { roots: ['backend'] },
    'react': { roots: ['frontend'] },
    'web-e2e': { roots: ['frontend'] },
  },
})
