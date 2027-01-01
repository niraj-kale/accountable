/** Starts, stops and resets a copy of the app for each test worker, and checks every test for errors. */
import { test as base, expect } from '@playwright/test'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { type Person, PUBLISHABLE_KEY, SAM, StandIn } from './supabase-stand-in.ts'

export { expect }

const run = promisify(execFile)
const windows = process.platform === 'win32'
export const root = resolve(import.meta.dirname, '..')
const python = join(root, '.venv', windows ? 'Scripts/python.exe' : 'bin/python')
const vite = join(root, 'node_modules/vite/bin/vite.js')

/** The day the tests take place: a Thursday. */
export const TODAY = '2026-10-15'

export type Records = 'sample' | 'empty' | 'big'

export function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer()
    server.once('error', fail)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => done(typeof address === 'object' && address ? address.port : 0))
    })
  })
}

export async function waitFor(check: () => boolean | Promise<boolean>, what: string, seconds = 30): Promise<void> {
  const deadline = Date.now() + seconds * 1000
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Waited ${seconds} seconds for ${what}`)
    await new Promise((next) => setTimeout(next, 50))
  }
}

/** The frontend serves its page, and the backend refuses anyone who isn't signed in. */
export async function answers(url: string): Promise<boolean> {
  try {
    const { status } = await fetch(url)
    return status === 200 || status === 401
  } catch {
    return false
  }
}

/** A program that's stopped along with everything it started. */
export class Program {
  output = ''
  readonly ended: Promise<number | null>
  private readonly child: ChildProcess

  constructor(command: string, args: string[], options: { cwd?: string; env: NodeJS.ProcessEnv }) {
    this.child = spawn(command, args, {
      cwd: root,
      ...options,
      detached: !windows,
      shell: windows && command === 'npm',
    })
    this.child.stdout?.on('data', (text) => (this.output += text))
    this.child.stderr?.on('data', (text) => (this.output += text))
    this.ended = new Promise((done) => this.child.once('close', done))
  }

  get running(): boolean {
    return this.child.exitCode === null && this.child.signalCode === null
  }

  async stop(): Promise<void> {
    if (this.running && this.child.pid) {
      if (windows) await run('taskkill', ['/pid', String(this.child.pid), '/t', '/f']).catch(() => {})
      else process.kill(-this.child.pid, 'SIGTERM')
    }
    const stopped = await Promise.race([
      this.ended.then(() => true),
      new Promise((late) => setTimeout(late, 10_000, false)),
    ])
    if (!stopped) {
      if (!windows && this.child.pid) process.kill(-this.child.pid, 'SIGKILL')
      throw new Error(`It didn't stop when asked to. ${this.output}`)
    }
  }
}

export class App {
  readonly folder = mkdtempSync(join(tmpdir(), 'accountable-test-'))
  readonly database = join(this.folder, 'data', 'accountable.db')
  readonly copies = join(this.folder, 'data', 'backups')
  readonly standIn = new StandIn()
  apiPort = 0
  webPort = 0
  private api?: Program
  private web?: Program

  get url(): string {
    return `http://127.0.0.1:${this.webPort}`
  }

  get env(): NodeJS.ProcessEnv {
    return this.environment(this.database)
  }

  private environment(database: string): NodeJS.ProcessEnv {
    if (!database.startsWith(this.folder)) throw new Error('The tests must never use the real database.')
    return {
      ...process.env,
      // Set to nothing, so the team's database is never used.
      DATABASE_URL: '',
      SUPABASE_URL: this.standIn.url,
      SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
      ACCOUNTABLE_DB: database,
      ACCOUNTABLE_API_PORT: String(this.apiPort),
      ACCOUNTABLE_WEB_PORT: String(this.webPort),
      ACCOUNTABLE_VITE_CACHE: join(this.folder, 'vite'),
      ACCOUNTABLE_TODAY: TODAY,
    }
  }

  /** What a browser holds once a person has signed in to this copy. */
  signedInState(person: Person = SAM) {
    const localStorage = [{ name: 'accountable-auth', value: JSON.stringify(this.standIn.signIn(person)) }]
    return { cookies: [], origins: [{ origin: this.url, localStorage }] }
  }

  /** Asks the backend as a signed-in person. */
  fetch(path: string, init: RequestInit = {}, person: Person = SAM): Promise<Response> {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${this.standIn.accessToken(person)}`)
    return fetch(`${this.url}${path}`, { ...init, headers })
  }

  /** Chooses the ports and starts the stand-in, whose address everything else is started with. */
  async prepare(): Promise<void> {
    this.apiPort = await freePort()
    this.webPort = await freePort()
    await this.standIn.start()
  }

  async start(): Promise<void> {
    await this.prepare()
    this.web = new Program(process.execPath, [vite], { cwd: join(root, 'frontend'), env: this.env })
    await Promise.all([this.startApi(), waitFor(() => answers(this.url), 'the frontend to start')])
  }

  async startApi(): Promise<void> {
    this.api = new Program(python, ['-m', 'accountable', 'serve'], { cwd: join(root, 'backend'), env: this.env })
    const api = this.api
    await waitFor(() => {
      if (!api.running) throw new Error(`The backend stopped: ${api.output}`)
      return answers(`http://127.0.0.1:${this.apiPort}/api/meta`)
    }, 'the backend to start')
  }

  async stopApi(): Promise<void> {
    await this.api?.stop()
  }

  async restart(): Promise<void> {
    await this.stopApi()
    await this.startApi()
  }

  async stop(): Promise<void> {
    await Promise.all([this.api?.stop(), this.web?.stop(), this.standIn.stop()])
    rmSync(this.folder, { recursive: true, force: true, maxRetries: 5 })
  }

  /** Runs `npm run seed` or `npm run clear` against this copy's database. */
  async command(name: 'seed' | 'clear'): Promise<string> {
    const program = new Program('npm', ['run', name], { env: this.env })
    const code = await program.ended
    if (code !== 0) throw new Error(program.output)
    return program.output
  }

  /** Replaces the records with a fresh copy, without restarting anything. */
  async reset(records: Records): Promise<void> {
    const source = new DatabaseSync(await this.template(records))
    // Node's backup doesn't wait while the app is still answering the last test's requests. It fails
    // straight away, with SQLite's code for success.
    const replaced = () =>
      backup(source, this.database).then(
        () => true,
        (error: { errcode?: number }) => {
          if (error.errcode === 0) return false
          throw error
        },
      )
    try {
      await waitFor(replaced, 'the app to finish reading its database')
    } finally {
      source.close()
    }
  }

  private async template(records: Records): Promise<string> {
    const path = join(this.folder, 'templates', `${records}.db`)
    if (!existsSync(path)) {
      const command = {
        sample: ['-m', 'accountable', 'seed'],
        empty: ['-m', 'accountable', 'clear'],
        big: ['-m', 'tests.big_data'],
      }
      await run(python, command[records], { cwd: join(root, 'backend'), env: this.environment(path) })
    }
    return path
  }
}

interface TestFixtures {
  /** The records a test starts with. Set with `test.use({ records: 'empty' })`. */
  records: Records
  /** Console errors a test expects, such as a failed request. Any other fails the test. */
  expectedErrors: RegExp | null
  app: App
  /** Whether the browser starts signed in. */
  signedIn: boolean
  noErrors: void
}

export const test = base.extend<TestFixtures, { workerApp: App }>({
  records: ['sample', { option: true }],
  expectedErrors: [null, { option: true }],
  signedIn: [true, { option: true }],
  workerApp: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const app = new App()
      try {
        await app.start()
        await use(app)
      } finally {
        await app.stop()
      }
    },
    { scope: 'worker', timeout: 60_000 },
  ],
  app: [
    async ({ workerApp, records }, use) => {
      await workerApp.reset(records)
      await use(workerApp)
    },
    { auto: true },
  ],
  baseURL: async ({ workerApp }, use) => use(workerApp.url),
  storageState: async ({ workerApp, signedIn }, use) => use(signedIn ? workerApp.signedInState() : undefined),
  noErrors: [
    async ({ page, expectedErrors }, use) => {
      const problems: string[] = []
      const note = (problem: string) => {
        if (!expectedErrors?.test(problem)) problems.push(problem)
      }
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') note(message.text())
      })
      page.on('pageerror', (error) => note(String(error)))
      page.on('request', (request) => {
        const { protocol, hostname } = new URL(request.url())
        if (protocol.startsWith('http') && hostname !== '127.0.0.1') note(`Asked another computer for ${request.url()}`)
      })
      await use()
      expect(problems, 'errors in the browser console').toEqual([])
    },
    { auto: true },
  ],
})
