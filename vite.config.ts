import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: [
        'favicon-64.png',
        'apple-touch-icon.png',
        'phoenix-logo.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-icon.svg',
      ],
      manifest: {
        name: 'Lớp Nhân Sinh — Thấu Suốt Nhân Sinh',
        short_name: 'Nhân Sinh',
        description: 'Ứng dụng Quản lý học tập & rèn luyện Lớp Nhân Sinh',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        theme_color: '#237A56',
        background_color: '#EEF7F3',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
});
