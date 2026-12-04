import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Integration tests share one database; run files sequentially
    fileParallelism: false,
    testTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://triptale:triptale@localhost:5433/triptale_test',
      AI_FORCE_MOCK: 'true',
      DEV_AUTH: 'true',
      STORAGE_LOCAL_ROOT: './.test-storage',
      ADMIN_EMAILS: 'admin@test.dev',
    },
  },
});
