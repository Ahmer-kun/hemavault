import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite()],
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    // Database-backed suites create real users (Argon2id) and exercise
    // transactional workflows; allow realistic headroom on loaded machines.
    testTimeout: 60000,
    hookTimeout: 60000,
    fileParallelism: false,
  },
});
