import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  // Phaser alone is larger than the default warning limit.
  build: { chunkSizeWarningLimit: 2000 },
  plugins: [
    {
      // The licences of everything that is built in have to travel with it.
      name: 'licences',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'fonts/OFL.txt', source: readFileSync('art/v2/fonts/OFL.txt') });
        const packages = ['phaser/LICENSE.md', 'idb/LICENSE', 'workbox-window/LICENSE'];
        const source = ['LICENSE', ...packages.map((file) => `node_modules/${file}`)]
          .map((file) => `${file.replace('node_modules/', '')}\n\n${readFileSync(file, 'utf8').trim()}`)
          .join(`\n\n${'-'.repeat(80)}\n\n`);
        this.emitFile({ type: 'asset', fileName: 'licences.txt', source: `${source}\n` });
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
