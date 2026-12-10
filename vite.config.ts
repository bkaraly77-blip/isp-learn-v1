import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'ISP-Learn',
        short_name: 'ISP-Learn',
        description: 'Plateforme de formation continue des infirmiers en exercice',
        lang: 'fr',
        dir: 'ltr',
        display: 'standalone',
        theme_color: '#0f172a',
        background_color: '#ffffff',
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/app/test-setup.ts'],
  },
});
