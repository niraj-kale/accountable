/** `npm run build` then `npm start`, which is how Render runs it. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { answers, App, expect, Program, test, waitFor } from './app.ts'
import { SAM } from './supabase-stand-in.ts'

/** Values no built file may hold. Only the two sign-in settings are built into the app. */
const PRIVATE = {
  DATABASE_URL: 'canary-database-address',
  ACCOUNTABLE_CANARY: 'canary-other-setting',
  VITE_CANARY: 'canary-vite-setting',
}

const builtText = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'))
    .join('\n')

test.use({ signedIn: false })

test('the built app signs in and survives a refresh, and holds no private setting', async ({ page }) => {
  test.setTimeout(90_000)
  const own = new App()
  let server: Program | undefined
  try {
    await own.prepare()
    const built = join(own.folder, 'dist')

    // The private values are given only to the build, which opens no database.
    const build = new Program('npm', ['run', 'build', '--', '--outDir', built, '--emptyOutDir'], {
      env: { ...own.env, ...PRIVATE },
    })
    expect(await build.ended, build.output).toBe(0)
    const text = builtText(built)
    expect(text).toContain(own.standIn.url)
    for (const value of Object.values(PRIVATE)) expect(text).not.toContain(value)

    const url = `http://127.0.0.1:${own.apiPort}`
    server = new Program('npm', ['start'], { env: { ...own.env, ACCOUNTABLE_DIST: built } })
    await waitFor(() => answers(`${url}/api/meta`), 'npm start')
    await page.goto(`${url}/contacts/1`)
    await page.getByLabel('Email').fill(SAM.email)
    await page.getByLabel('Password').fill(SAM.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    const contact = page.getByRole('main').getByRole('heading', { level: 1 })
    await expect(contact).toBeVisible()
    await page.reload()
    await expect(contact).toBeVisible()
    await expect(page).toHaveURL(`${url}/contacts/1`)
  } finally {
    await server?.stop()
    await own.stop()
  }
})
