// Claude Code runs this before a tool call. Exit code 2 blocks the call.
import { readFileSync, realpathSync } from 'node:fs'
import { basename } from 'node:path'

// `.env` itself, not `.env.example` or `process.env`
const NAMES_ENV_FILE = /(?<!\w)\.env(?![\w.-])/i

const isEnvFile = (path) => basename(path).toLowerCase() === '.env'

// Where a link leads, so that a link to .env is blocked too
function realPath(path) {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

const { tool_input: input } = JSON.parse(readFileSync(0, 'utf8'))
const file = input.file_path ?? input.notebook_path

// Whether a shell command only reads can't be told reliably, so naming .env is enough
const touchesEnv = file ? [file, realPath(file)].some(isEnvFile) : NAMES_ENV_FILE.test(input.command ?? '')

if (touchesEnv) {
  console.error('Blocked: .env holds secrets and only the user edits it. Ask them to make the change.')
  process.exitCode = 2
}
