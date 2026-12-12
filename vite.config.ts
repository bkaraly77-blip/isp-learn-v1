import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const isTest = mode === 'test';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isTest
        ? []
        : [
            VitePWA({
              registerType: 'prompt',
              includeAssets: [
                'icons/icon.svg',
                'icons/icon-192.png',
                'icons/icon-512.png',
                'icons/icon-maskable-512.png',
                'icons/apple-touch-icon-180.png',
              ],
              manifest: {
                id: '/',
                name: 'ISP-Learn',
                short_name: 'ISP-Learn',
                description: 'Plateforme de formation continue des infirmiers en exercice',
                lang: 'fr',
                dir: 'ltr',
                start_url: '/',
                scope: '/',
                display: 'standalone',
                theme_color: '#0d736c',
                background_color: '#f6f8f7',
                icons: [
                  {
                    src: '/icons/icon-192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/icons/icon-512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/icons/icon-maskable-512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                  {
                    src: '/icons/icon.svg',
                    sizes: 'any',
                    type: 'image/svg+xml',
                    purpose: 'any',
                  },
                ],
              },
              workbox: {
                runtimeCaching: [
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'StaleWhileRevalidate',
                    options: {
                      cacheName: 'google-fonts-stylesheets',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 30,
                      },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-webfonts',
                      expiration: {
                        maxEntries: 30,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                ],
              },
            }),
          ]),
    ],
    ...(isTest
      ? {
          resolve: {
            alias: {
              'virtual:pwa-register': '/src/app/pwa-register-test-stub.ts',
            },
          },
        }
      : {}),
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)/,
                priority: 30,
              },
              {
                name: 'vendor-storage',
                test: /node_modules[\\/](dexie|zod)/,
                priority: 20,
              },
              {
                name: 'vendor-remote',
                test: /node_modules[\\/]@supabase[\\/]/,
                priority: 15,
              },
              {
                name: 'vendor-i18n',
                test: /node_modules[\\/](i18next|react-i18next)/,
                priority: 10,
              },
            ],
          },
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/app/test-setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      exclude: ['node_modules/**', 'dist/**', 'e2e/**'],
    },
  };
});
