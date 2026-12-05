import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  // vite.config.ts is a function of the mode (dev:lan adds https); tests use the plain config.
  viteConfig({ command: 'serve', mode: 'test' }),
  defineConfig({
    test: {
      environment: 'happy-dom',
      include: ['test/unit/**/*.test.ts'],
      setupFiles: ['test/setup.ts'],
      // All test files at once on a busy machine (a virus scanner reading every file) slow down tests that read
      // files or start processes; 5 s timed out at random there.
      testTimeout: 15_000,
    },
  }),
);
