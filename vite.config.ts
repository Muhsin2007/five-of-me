import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  // Phaser alone is larger than the default warning limit.
  build: { chunkSizeWarningLimit: 2000 },
  plugins: [
    {
      // The licence of the typeface has to travel with it.
      name: 'font-licence',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'fonts/OFL.txt', source: readFileSync('art/v2/fonts/OFL.txt') });
      },
    },
    VitePWA({
      // The page decides when a new version takes over, see src/pwa.ts.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Five of Me',
        short_name: 'Five of Me',
        description: 'You are the whole team.',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#121315',
        theme_color: '#121315',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,txt}'],
        maximumFileSizeToCacheInBytes: 5_000_000,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
