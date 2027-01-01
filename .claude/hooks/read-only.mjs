// The subagents in .claude/agents run this before a tool call. Exit code 2 blocks the call.
// It allows only what is listed here, so a command it doesn't know is blocked.
import { readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'

const READERS = new Set(['cat', 'cd', 'grep', 'head', 'ls', 'pwd', 'tail', 'wc'])
const GIT_READERS = new Set(['diff', 'grep', 'log', 'ls-files', 'merge-base', 'rev-parse', 'show', 'status'])
// Git options that write a file or start another program, which git also accepts shortened
const GIT_BANNED = ['--output', '--ext-diff', '--textconv', '--open-files-in-pager']
// Whole commands each agent may also run
const EXTRA = { reviewer: [], 'ui-check': ['npm run dev:test'] }

// One piece of a command: a space, a joiner, a quoted string or plain text.
// Anything else, such as a redirect, $, a backtick or a second line, matches nothing.
const PIECE = /([ \t]+)|(&&|\|\|?|;)|'([^'\n]*)'|"((?:[^"\\$`\n]|\\.)*)"|([^ \t\n'"\\$`<>&|;(){}]+)/y

// The words of each command in the line, or null if the line holds something not allowed
function parse(line) {
  const commands = [[]]
  let word = null
  const endWord = () => {
    if (word !== null) commands.at(-1).push(word)
    word = null
  }
  PIECE.lastIndex = 0
  while (PIECE.lastIndex < line.length) {
    const match = PIECE.exec(line)
    if (!match) return null
    const [, space, joiner, single, double, plain] = match
    if (space || joiner) {
      endWord()
      if (joiner) commands.push([])
    } else {
      word = (word ?? '') + (single ?? double ?? plain)
    }
  }
  endWord()
  return commands.filter((words) => words.length)
}

function isBannedOption(arg) {
  const name = arg.split('=')[0]
  if (name.startsWith('--')) return name.length > 2 && GIT_BANNED.some((banned) => banned.startsWith(name))
  return /^-[^-]*O/.test(arg)
}

function onlyReads([name, ...args]) {
  if (name !== 'git') return READERS.has(name)
  const [sub, ...rest] = args[0] === '--no-pager' ? args.slice(1) : args
  if (sub === 'branch') return rest.join(' ') === '--show-current'
  return GIT_READERS.has(sub) && !rest.some(isBannedOption)
}

function allowedCommand(agent, line) {
  if (EXTRA[agent].includes(line.trim())) return true
  return parse(line)?.every(onlyReads) ?? false
}

// Playwright tools save to `filename` when given one
function allowedFile(filename) {
  const project = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
  return !filename || resolve(project, filename).startsWith(resolve(project, '.playwright-mcp') + sep)
}

try {
  const agent = process.argv[2]
  const { tool_name: tool, tool_input: input } = JSON.parse(readFileSync(0, 'utf8'))
  if (tool === 'Bash' && !allowedCommand(agent, input.command)) {
    const extra = EXTRA[agent].map((command) => `, or exactly \`${command}\``).join('')
    console.error(
      `Blocked: ${agent} only reads. Use ${[...READERS].join(', ')}, git ${[...GIT_READERS].join('/')} ` +
        `or git branch --show-current${extra}. No redirects or $.`,
    )
    process.exitCode = 2
  } else if (tool !== 'Bash' && !allowedFile(input.filename)) {
    console.error(`Blocked: ${agent} saves files only inside .playwright-mcp/.`)
    process.exitCode = 2
  }
} catch (error) {
  // Any other exit code would let the call through
  console.error(`Blocked: the read-only hook failed: ${error.message}`)
  process.exitCode = 2
}
