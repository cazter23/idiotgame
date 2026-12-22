import { defineConfig } from 'vite';

// Relative base so the built game works from any folder or GitHub Pages path.
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const path = id.replace(/\\/g, '/');
          if (path.includes('/node_modules/three/')) return 'three';
          if (path.includes('/node_modules/matter-js/')) return 'matter-js';
        },
      },
    },
  },
});
