import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig } from 'vitest/config'

const apiPort = process.env.ACCOUNTABLE_API_PORT || '8000'
const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT || 5173)

/** The only settings that reach the browser. Anything else in .env stays on this computer. */
const BROWSER_SETTINGS = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY']
const TEST_SETTINGS: Record<string, string> = {
  SUPABASE_URL: 'http://supabase.test',
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
}

function envFile(): Record<string, string | undefined> {
  const path = new URL('../.env', import.meta.url)
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}
}

/** A variable that is set, even to nothing, wins over .env, as it does for the backend. */
function browserSettings(command: 'build' | 'serve', mode: string) {
  const found = mode === 'test' ? TEST_SETTINGS : { ...envFile(), ...process.env }
  const missing = BROWSER_SETTINGS.filter((name) => !found[name])
  if (command === 'build' && missing.length > 0) {
    throw new Error(`Set ${missing.join(' and ')} in .env or the environment before building.`)
  }
  return Object.fromEntries(
    BROWSER_SETTINGS.map((name) => [`import.meta.env.${name}`, JSON.stringify(found[name] ?? '')]),
  )
}

export default defineConfig(({ command, mode }) => ({
  define: browserSettings(command, mode),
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
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test-auth.ts', 'src/test-setup.ts', 'src/test-utils.tsx'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
}))
