import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 700 },
  test: { environment: 'node', include: ['src/**/*.test.js', 'scripts/**/*.test.js'] },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'schools.json', 'subjects.json'],
      manifest: {
        name: 'Effective 40 — KCSE results',
        short_name: 'Effective 40',
        description: 'KCSE results entry and analysis for Kirinyaga sub-county schools.',
        start_url: '/#/overview',
        scope: '/',
        display: 'standalone',
        background_color: '#F6F7F9',
        theme_color: '#0F1B2D',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff2,json,svg}'],
        globIgnores: ['images/1.jpg'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        // Firebase traffic is never cached by the service worker (defect D10).
        navigateFallbackDenylist: [/^\/__/],
        runtimeCaching: [],
      },
    }),
  ],
});
