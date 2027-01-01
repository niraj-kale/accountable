import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const apiPort = process.env.ACCOUNTABLE_API_PORT || '8000'
const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT || 5173)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The browser tests give each copy of the app a cache of its own.
  cacheDir: process.env.ACCOUNTABLE_VITE_CACHE || 'node_modules/.vite',
  server: {
    host: '127.0.0.1',
    port: webPort,
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${apiPort}` },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      // Every source file counts, including ones no test imports.
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test-setup.ts', 'src/test-utils.tsx'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
})
