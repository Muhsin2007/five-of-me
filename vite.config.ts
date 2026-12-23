import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Phaser alone is larger than the default warning limit.
  build: { chunkSizeWarningLimit: 2000 },
});
