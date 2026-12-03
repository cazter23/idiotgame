import { defineConfig } from 'vite';

// Relative base so the built game works from any folder or GitHub Pages path.
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
