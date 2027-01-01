// Claude Code runs this when a turn ends. Exit code 2 sends the failure back to be fixed.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const { stop_hook_active: alreadySentBack } = JSON.parse(readFileSync(0, 'utf8'))

// Block once only, so a failure that can't be fixed doesn't loop forever
if (!alreadySentBack) {
  const check = spawnSync('npm run check:quick', {
    cwd: process.env.CLAUDE_PROJECT_DIR,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  })
  if (check.status !== 0) {
    process.stderr.write(`npm run check:quick failed. Fix it.\n${check.stdout}${check.stderr}`)
    process.exitCode = 2
  }
}
