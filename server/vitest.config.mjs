import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    globalSetup: ['./tests/globalSetup.mjs'],
    setupFiles: ['./tests/envSetup.js', './tests/dbSetup.js'],
    pool: 'forks',
    testTimeout: 30000,
    hookTimeout: 60000,
    coverage: { include: ['services/**', 'utils/**', 'controllers/**', 'middleware/**'] },
  },
});
