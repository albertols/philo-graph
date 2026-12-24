import { defineConfig } from 'vite';

// Benchmark pages. Production build only: the numbers must not come from a dev server.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 5000,
  },
});
