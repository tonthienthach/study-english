import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`.
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    // Tests are hermetic: never pick up a DATABASE_URL from .env (in-memory adapters).
    env: { DATABASE_URL: '' },
    root: './',
    include: ['**/*.spec.ts'],
  },
});
