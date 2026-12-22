import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

dotenv.config({ path: '../../.env' });

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      reporter: ['text', 'html'],
    },
  },
});
