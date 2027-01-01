/**
 * `npm run dev:test`: the app with a database of its own and a stand-in for Supabase's sign-in, so it
 * needs no real password and never touches Supabase.
 */
import { spawn } from 'node:child_process'
import { connect } from 'node:net'
import { join, resolve } from 'node:path'
import { PUBLISHABLE_KEY, SAM, StandIn } from './supabase-stand-in.ts'

const STAND_IN_PORT = 54329
const root = resolve(import.meta.dirname, '..')
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT || 8000)
const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT || 5173)

const isTaken = (port: number) =>
  new Promise<boolean>((done) => {
    const socket = connect({ host: '127.0.0.1', port })
    const end = (taken: boolean) => {
      socket.destroy()
      done(taken)
    }
    socket.once('connect', () => end(true)).once('error', () => end(false))
  })

// Checked first, so nobody takes an app already on these ports, perhaps with real records, for this one.
for (const port of [apiPort, webPort, STAND_IN_PORT]) {
  if (await isTaken(port)) {
    console.error(`Port ${port} is already in use, so the test app can't start. Close what's using it and try again.`)
    process.exit(1)
  }
}

const standIn = new StandIn()
await standIn.start(STAND_IN_PORT)
console.log(`Sign in as ${SAM.email} with the password ${SAM.password}`)

const app = spawn('npm', ['run', 'dev'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    // Set to nothing, so the team's database is never used.
    DATABASE_URL: '',
    SUPABASE_URL: standIn.url,
    SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
    ACCOUNTABLE_DB: join(root, 'data/test/accountable.db'),
  },
})
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => app.kill(signal))
app.once('close', async (code) => {
  await standIn.stop()
  process.exitCode = code ?? 0
})
