import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  // Phaser alone is larger than the default warning limit.
  build: { chunkSizeWarningLimit: 2000 },
  plugins: [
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
        background_color: '#05070c',
        theme_color: '#05070c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp}'],
        maximumFileSizeToCacheInBytes: 5_000_000,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
