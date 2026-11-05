import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
const alias = { '@': fileURLToPath(new URL('.', import.meta.url)) };
export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'local',
          include: ['tests/services/**/*.test.ts', 'tests/local/**/*.test.ts'],
          env: { SHOP_TEST_LOCAL: 'true' },
          fileParallelism: false,
        },
      },
      { resolve: { alias }, test: { name: 'unit', include: ['tests/calc/**/*.test.ts'] } },
      {
        resolve: { alias },
        test: {
          name: 'integration',
          include: ['tests/services/**/*.test.ts', 'tests/rules/**/*.test.ts'],
          fileParallelism: false,
          testTimeout: 30000,
          hookTimeout: 30000,
        },
      },
    ],
  },
});
