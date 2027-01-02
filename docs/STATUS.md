The MVP is built, following `docs/changes/mvp/plan.md`. The chosen look is the Day sheet mockup, `docs/mockups/mockup-2-day-sheet.html`.

The documents are organized for further changes: `docs/spec.md` summarizes the whole product as it stands and indexes the area files in `docs/specs/`, and each change's intent and plan are in `docs/changes/<branch name>/`. Coding guidelines are in `docs/STANDARDS.md`, and review checks changes against them.

What works:

- **Dashboard:** follow-ups, recent activity, the main figures, and charts of revenue, deals won, the open pipeline and the sales funnel
- **Organizations, contacts and deals:** add, search, sort, open, edit and delete, each with its own page showing what it's linked to
- **Pipeline:** drag deals between and within columns, with undo after a deal is won or lost
- **Activities:** log calls, notes, emails and follow-ups on contacts and deals, each with a timeline
- **Dark mode:** Light, Dark or System, chosen in the user menu and remembered by the browser. Screenshots of both modes, from before the menu, are in `docs/changes/dark-mode/`

## Multi-user (in progress, `multi-user` branch)

Phase 1 of `docs/changes/multi-user/plan.md` is built: sign-in with Supabase Auth, Postgres or SQLite, who added and last changed each record, and `render.yaml`. Phase 2 is built: a top bar on every page with a search for organizations, contacts and deals. Phase 3 is built: a user menu in the top bar with the name and email, the theme and "Sign out". ui-check, the checks by hand, the review and `docs/IMPROVE.md` from the plan's Close step are done. Render and the merge are left, and the branch hasn't been pushed, so CI hasn't run on it.

The checks by hand below, against Supabase, are done. Nothing has run on Render. ui-check ran on the stand-in: the highlighted row in the user menu and the search list, which was faint, now has an outline. One minor point is open: in dark mode, the unticked follow-up box on a timeline looks disabled. The build warns that the main bundle is 1.25 MB.

It's been tested on a Mac with Chrome, but not on Windows or Linux.

### Setting up Supabase

1. In the dashboard, turn sign-up off, and add each person with their name (`display_name` in user metadata). If the dashboard can't set it, run this in the SQL editor: `update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"display_name":"Sam Reed"}' where email = 'sam@example.com';`
2. Check that the project signs tokens with an asymmetric key (ES256). The backend does not accept the old shared secret.
3. Write `.env` with `DATABASE_URL` (the **session pooler** string, special characters in the password percent-encoded), `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.

### Checks by hand

- `npm run dev` on an empty project loads the sample data once.
- Sign in. Add, edit, move, undo, mark done and delete one of each. Reload and restart.
- With the publishable key, Supabase's Data API reads and changes nothing, and sign-up is refused.
- `npm run seed` with a wrong word changes nothing.
- `npm run build`, then `npm start`, signed in.

## Ideas for later

- **Use the full screen width.** In a wide browser window there's a big empty margin on the right; the pages should fill it

## Review findings

From the review of the `mvp` branch against `main` on December 31, 2026, using `docs/REVIEW.md`. The security pass found nothing. All six are fixed, each with tests.

Important:

- [x] **A rescheduled follow-up could vanish from the dashboard.** Giving a follow-up that was already done a new date left it marked done, so it was never listed (ACT-5). A new date now opens it again
- [x] **A window left in view overnight kept yesterday's date.** Calls were then logged on the wrong day, and the dashboard's heading was a day behind (ACT-1). The day is now checked every minute and whenever the window is used again
- [x] **A second Undo message removed the first,** so the first couldn't be undone for the full 10 seconds (PIPE-7, ACT-5). Each message now stays for its own 10 seconds, and Ctrl+Z undoes the latest first

Nits:

- [x] **Short dates.** Pipeline cards, follow-ups and recent activity showed `Jan 29`, `Jan 2025` or `Yesterday` (GEN-4). They now show `Jan 29, 2026`. To make room on a card, the probability moved up beside the organization. On a screen 1280 pixels wide, values of $1,000,000 or more are shortened, with the full amount on hover
- [x] **A locked database gave a long technical error.** `npm run seed` and `npm run clear` now say in plain words that nothing was changed, and where the copy is (DATA-3)
- [x] **Impossible numbers sent straight to the API gave a 500 error.** A value of `Infinity` and record numbers too large for the database now get a 422

### Second review

Another review of the same branch, also on December 31, 2026. The security pass found nothing. All six are fixed, and all but the unlisted package have new tests.

Important:

- [x] **Changing a deal's stage in the form and then changing it back saved the wrong values.** A won deal lost its real close date and took today's, which moved its revenue to this month. An open deal with no close date took today's, so it was late the next day. A probability set by hand went back to the usual one (DEAL-1). Choosing the first stage again now puts back what the form had, and today's date, filled in for Won or Lost, goes away if an open stage is chosen before saving
- [x] **Ctrl+Z in a date field reversed a saved change.** Within 10 seconds of winning a deal or marking a follow-up done, pressing it while typing a date undid that instead, and nothing said so. Ctrl+Z now leaves saved changes alone while a form or a dialog is in use, and does nothing in a date. The message's Undo button still works

Nits:

- [x] **Undoing two wins, oldest first, left the contact a customer** with no deal won. Newest first worked (PIPE-7). Their status now goes back in either order, and the spec says so
- [x] **Two unsaved forms on one page caused a warning in the browser's console.** Nothing was lost. Only the latest form asks now, and the other takes over once it's closed
- [x] **A package was used without being listed.** `@internationalized/date` was only there because another package installs it. It's now in `frontend/package.json`, at the same version
- [x] **A broken character sent to the API gave a 500 error.** Half of an emoji is one example. It now gets a 422, with a message beside the field

### Third review

Another review of the same branch, also on December 31, 2026. It found nothing important, and the security pass found nothing. All four are fixed, and the first three have new tests.

Nits:

- [x] **Double-clicking "Log call" showed an error after saving.** The call was logged once, but the second click sent the emptied form, which said "Say what happened." as if nothing had been saved. A second press within half a second of saving is now ignored, unless something new has been typed
- [x] **A whole name typed in a box that finds records was refused on Enter.** Tab chose the matching record, but Enter said to choose a name from the list (REC-6). Enter now chooses it too, and pressing it again saves
- [x] **A half-typed date said "Finish the date, or clear it." with no button to clear it.** The button appeared only once the date was complete. It's now there as soon as any part is typed
- [x] **The spec described the old layout of a pipeline card.** The first review's fix moved the probability up beside the organization, but the spec still had it on the last line. The spec now matches the cards

### Fourth review

Another review of the same branch, also on December 31, 2026. The security pass found nothing. All four are fixed, and the first three have new tests.

Important:

- [x] **A date with one part deleted was saved as a different date, with no error.** Deleting the day of `10/23/2026` left `10/dd/2026` in the box, but saving a deal kept October 2, which made it late. The same happened to the dates of activities and follow-ups (DEAL-7, ACT-1, ACT-2). The form now says "Finish the date, or clear it." and saves nothing. In the same way, pressing Enter on a day that doesn't exist, such as `2/31/2026`, kept the old date. It's now refused too

Nits:

- [x] **"Finish the date, or clear it." stayed under a finished date.** It appeared when half a date was typed and then Tomorrow or Won filled in the rest. The date is now checked once it's drawn, so the message goes
- [x] **A follow-up opened again in another tab stayed off a dashboard that was already open** until the page was refreshed. It was missing from the overdue count too (DASH-2). It now comes back as soon as the dashboard loads its figures again
- [x] **A browser test failed now and then.** The one that logs each type of activity could count a timeline before it had loaded. It now waits for the first entry

### Fifth review

Another review of the same branch, also on December 31, 2026. The security pass found nothing. Both are fixed in one place, `frontend/src/lib/secondPress.ts`, with new tests. The second half of a double click, or of Enter or Space pressed twice within half a second, is now ignored everywhere if what's there isn't what was pressed first. Separate clicks still count, and so does double-clicking something that stays put.

Important:

- [x] **Double-clicking a follow-up's checkbox marked the next one done too.** The first click takes the follow-up off the list and the rest move up, so the second click landed on the next one (ACT-5). Only the one that was clicked is marked done now

Nits:

- [x] **Double-clicking a button that closes a form could open another record.** The form was gone by the second click, which landed on the table row underneath. Nothing was lost or saved twice. In the same way, pressing Enter twice in the form for adding a record saved it once, then opened a new, empty form, and pressing Space twice on Cancel opened the form again. The form now closes and nothing else happens

### Sixth review

Another review of the same branch, on January 1, 2027. It found nothing important, and the security pass found nothing. Both nits are fixed, along with a third found while testing them. All have new tests.

Nits:

- [x] **Quick clicks on a button did nothing if the first one only closed a calendar.** With the calendar open in the deal form, the first click on Add deal closes the calendar, and every quick click after it was ignored, with nothing to say so. "Log call" did the same. Nothing was lost, and clicking again after a pause worked. The fifth review's fix caused this. The second click now counts. So does a click whose first half never reached the page, such as the one that brings Chrome's window to the front, though that was only tried by imitating it
- [x] **A half-typed date was lost without asking.** Closing a form with Cancel, Escape or the browser's Back button asks first if anything has changed, but a date with only some of its parts typed didn't count as a change. It does now, and so do a date with a part deleted and a day that doesn't exist
- [x] **Four or more quick clicks on "Log call" showed an error after saving.** The third review's fix ignored clicks for half a second after saving, so a later one sent the emptied form, which said "Say what happened." Quick clicks are now ignored until there's a pause

## Dark mode review

From the review of the `dark-mode` branch against `main` on January 1, 2027, using `docs/REVIEW.md`. It found nothing important, and the security pass found nothing. The three nits are open:

- [ ] **The open Stage and Status lists are drawn by Chrome,** so in dark mode they aren't the `#0D3644` that the spec gives pick lists. The plan accepted this, but the spec doesn't say so
- [ ] **The spec doesn't list the hover color in calendars and pick lists** (`#133F4E` in dark mode)
- [ ] **The branch has one build commit,** where the plan asked for one per phase

One run of `npm run check` during the review failed a speed test: sorting Deals took 102 ms against a limit of 100. It then passed five times out of five. It wasn't compared with `main`.

## Multi-user review

From the review of the `multi-user` branch against `main` on January 2, 2027, using `docs/REVIEW.md`. It didn't run any tests. All four important findings are fixed, and three of the five nits are open. An independent review the same day (`docs/INDEPENDENT_REVIEW.md`) rated two of the nits important, and both are now fixed.

Important:

- [x] **Part of the database password could be printed.** With an unencoded `@` in it, the rest was read as the host, which the connection error quoted. Such an address is now refused. A doubled `@` had been typed into the address while setting up
- [x] **A reload while Supabase couldn't renew the sign-in showed the sign-in screen** (AUTH-3). It now says sign-in can't be reached, and opens once it's renewed
- [x] **The spec's new words for a failed save were never put in the code.** The messages for no reply now ask you to check you're online
- [x] **Three unit tests took over a second,** against `intent.md`. They waited in real time, and now move the clock

Nits:

- [ ] Every 400 from Supabase reads as a wrong email or password, including an unconfirmed or banned user
- [ ] If the backend refuses every new token, signing in brings the sign-in screen straight back with no explanation
- [ ] The top bar's speed test depends on how fast the computer is, as PERF-1 asks
- [x] On Render, a missing `DATABASE_URL` silently used SQLite on a disk that doesn't last. The app now stops and names it
- [x] SQL errors carried their values, so names and emails could reach Render's logs. They're now logged without them

## What went wrong on multi-user

- ui-check found that the highlighted row in the user menu and the search list was faint. Fixed. The dark follow-up box above is open
- Backend tests that start the app failed when port 8000 or `ACCOUNTABLE_API_PORT` was in use, on January 1 and 2, and passed once it was free. The tests now pick their own port
- `npm run check` failed twice on January 2 because another Vitest run held the coverage folder, and passed when run alone. `AGENTS.md` now says one run at a time
- A search end-to-end test failed because the open results hid the table from it. The test was wrong, and was fixed
- Words or rules in the spec that the code didn't match have now turned up on three changes (a pipeline card, dark mode's colors, the failed save). `AGENTS.md` now says to change both
- Waiting in real time in a test has now caused trouble twice (CI's double presses, the slow unit tests). Suggested for `docs/STANDARDS.md`, for the person to add: "In tests, move the clock instead of waiting"
- The new test of a reload during an outage makes the end-to-end tests about half a minute longer

Found on January 2 after the independent review's fixes: two end-to-end tests (who added each record, and two contacts with the same name) failed, and passed when run again. If the contacts hadn't loaded when a name was put in the Main contact box in one go, as a paste does, the list stayed closed. Fixed, with a test

## Checks

Added on January 1, 2027, on the `harness` branch: `npm run check`, with Prettier, ESLint, ruff, tsc, ty, gitleaks, a complexity limit of 15, and 80% unit test coverage.

Three lines are excused from a lint rule, each with its reason beside it:

- `Dialog.tsx` focuses the safe button (`jsx-a11y/no-autofocus`)
- `Board.tsx` uses TanStack Virtual, which the React Compiler can't memoize (`react-hooks/incompatible-library`). The compiler isn't used
- `e2e/app.ts` writes `{}` because Playwright requires it (`no-empty-pattern`)

ESLint 10 is used with an npm override, because `eslint-plugin-jsx-a11y` doesn't list it yet. ESLint 9 is no longer supported.

Fixed while adding the checks: a day that doesn't exist, such as `2/31/2026`, was saved as `2/28/2026` without a word if Save was clicked straight from the date (FORM-4).

## Hooks

- **Before a commit** (`lefthook.yml`, installed by `npm run setup`): formats the staged files, then runs ESLint, ruff, tsc, ty and gitleaks. No tests
- **When Claude Code finishes a turn** (`.claude/hooks/check-on-stop.mjs`): runs `npm run check:quick` and sends a failure back to be fixed. It does this once, then lets the turn end without checking again
- **Before Claude Code uses a tool** (`.claude/hooks/protect-env.mjs`): blocks edits to `.env`, and any shell command that names it, even to read it. A command that reaches the file without naming it, such as through a wildcard or a script, isn't caught

## Subagents

Two project subagents are in `.claude/agents/`, both on Sonnet. Both were used on `multi-user`.

- `reviewer` reviews a branch with `docs/REVIEW.md`. It has no editing tools
- `ui-check` checks the running app with the Playwright MCP server and saves screenshots in `.playwright-mcp/`
- Both run `.claude/hooks/read-only.mjs` before a tool call. It allows only listed reading commands (and `npm run dev` for `ui-check`), and stops Playwright saving outside `.playwright-mcp/`. It doesn't stop clicks in the app that change records

## Improving the harness

`docs/IMPROVE.md` says how to improve the harness after a change. `AGENTS.md` says to follow it at Deploy, after the review fixes and before the merge.

## CI

`.github/workflows/ci.yml` has one job, `check`, which runs on every push to any branch. It scans the whole history for secrets with gitleaks first, then installs Node.js 26 and the latest uv, and runs `npm run check:quick`. It uses no secrets. It doesn't run the end-to-end tests, so run `npm run check` locally for those.

Its first run on GitHub failed two double-click tests: the slower runner stretched the gap between the clicks past what the app counts as a double click. The tests now tell the page when each click happened, and with that fix it passed on GitHub.

A later run failed the test that starts a second copy of the app. Vite refused the second copy with its own message before it tried the port, so the app didn't say which port was taken. It passed only when the backend failed first. `vite` now runs with `--bypass-lock`, and the test also starts each server on its own. The next run failed the test that presses a key twice: the runner stretched the 150 ms between the presses past half a second. It now tells the page when each press happened, as the double-click tests do. The run after that passed, on January 1, 2027. So did the latest run on the fork, on `main`, which was the first without the end-to-end tests (checked January 2).

Tests that depend on how fast the computer is have now failed four times: a timeline counted before it had loaded, double clicks, a key pressed twice, and the speed test below. ESLint now refuses Playwright's `dblclick` in `e2e/`, and the last two tests that used it use `doubleClick`. The rule can't catch a key pressed twice with a timed wait between.

Still open: the speed test that sorts Deals has failed twice on a Mac (102 ms and 107 ms, limit 100) and passed when run again. CI no longer runs it.

## Commands

Install Node.js 24 or later, uv and gitleaks first, then run these in the project folder:

- `npm run setup` installs everything. Run it once, with an internet connection
- `npm run dev` starts Accountable at http://127.0.0.1:5173. Ctrl+C stops it
- `npm test` runs all the tests, and fails if any of them fail. It needs Google Chrome and never touches your data
- `npm run check` runs every check and test. `npm run check:quick` leaves out the end-to-end tests
- `npm run format` fixes the formatting
- `npm run seed` replaces everything with the sample data. On Supabase it asks you to type `replace`
- `npm run clear` removes everything. On Supabase it asks you to type `delete`
- `npm run build` then `npm start` runs the built app
- `npm run dev:test` runs the app with a stand-in sign-in and its own SQLite database

The first start adds sample data. Refresh the page after `seed` or `clear` if it's open.

## Your data

With `DATABASE_URL` set, the records are in Supabase, and Accountable saves no copy of them. Otherwise everything is in one file, `data/accountable.db`, which isn't in Git. `seed` and `clear` then first save a copy of it in `data/backups/`, named with the date and time, and print where it is.

To put a copy back:

1. Stop Accountable with Ctrl+C
2. If you want to keep what's there now, copy `data/accountable.db` somewhere else
3. Copy the file you want from `data/backups/` over `data/accountable.db`
4. Start it again with `npm run dev`
