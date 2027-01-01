import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts', 'apps/server/**/*.test.ts', 'apps/edge-worker/**/*.test.ts'],
    environment: 'node',
  },
});
