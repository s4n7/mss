/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// Vite base path.
//
// Default is './' (relative) so the production build can be dropped into ANY
// subfolder of the XAMPP htdocs directory (e.g. C:\xampp\htdocs\m-screen-r\)
// and served by Apache without reconfiguration. The app uses HashRouter, so
// no server-side rewrite rules are required.
//
// To pin an absolute path instead (e.g. for a domain-root deploy), set:
//   VITE_BASE_PATH=/            -> served from web root
//   VITE_BASE_PATH=/mss/        -> served from /mss/ subpath
const base = process.env.VITE_BASE_PATH ?? './';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // The service worker caches ONLY static app shell assets.
      // Decrypted patient records are NEVER cached.
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'M-Screen R',
        short_name: 'M-Screen R',
        description: 'Local-first prenatal biochemical screening laboratory platform',
        theme_color: '#1d2e50',
        background_color: '#f0f4fa',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // Never cache IndexedDB / dynamic data requests.
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2020',
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    coverage: { reporter: ['text', 'html'] },
  },
});
