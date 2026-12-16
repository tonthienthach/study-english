import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    // Tests are hermetic: never pick up a DATABASE_URL from .env (in-memory adapters).
    env: { DATABASE_URL: '' },
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
