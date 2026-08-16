import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { crDevServerPlugin } from './src/server/crDevServerPlugin.js';

export default defineConfig({
  plugins: [react(), tailwindcss(), crDevServerPlugin()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/feat/**'],
  },
});
