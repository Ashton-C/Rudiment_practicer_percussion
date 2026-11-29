import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: {
    // The lazily-loaded notation chunk is VexFlow + its embedded music font (~475 kB gzip).
    chunkSizeWarningLimit: 1100,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
