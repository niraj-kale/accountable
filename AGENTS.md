# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Read first

Read `docs/spec.md` before anything else. It describes the whole product as it stands today.

## Changes

Each change has a folder, `docs/changes/<branch name>/`, with its `intent.md` (what the change is for) and `plan.md` (how to build it). Read only the folder for the current change, named after the current branch. Don't read the other change folders.

When what you build differs from `docs/spec.md`, including a gap the plan accepts or a value the plan picks, update `docs/spec.md` in the same change.

## Where to find things

- `docs/spec.md`: the product as it stands
- `docs/changes/<branch name>/`: the current change's intent and plan
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: coding guidelines to follow when writing code
- `.claude/skills/brand/SKILL.md`: the look, for UI work
- `docs/STATUS.md`: what's done so far
- `docs/IMPROVE.md`: improving the harness. Follow it at Deploy, after the review fixes and before the merge

Update `docs/STATUS.md` when you finish a piece of work

## Checks

`npm run check` runs everything: formatting (Prettier and ruff format), lint (ESLint and ruff check), type checks (tsc and ty), a secret scan (gitleaks), and `npm test`, which is the unit tests (frontend and backend, each needing at least 80% coverage) then the end-to-end tests in Chrome. It fails if any of them fail. Run it before you call a piece of work finished, and fix what fails

`npm run check:quick` runs the same without the end-to-end tests. `npm run format` fixes the formatting. gitleaks has to be installed separately
