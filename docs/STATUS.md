The MVP is built, following `docs/plan.md`. The chosen look is the Day sheet mockup, `docs/mockups/mockup-2-day-sheet.html`.

What works:

- **Dashboard:** follow-ups, recent activity, the main figures, and charts of revenue, deals won, the open pipeline and the sales funnel
- **Organizations, contacts and deals:** add, search, sort, open, edit and delete, each with its own page showing what it's linked to
- **Pipeline:** drag deals between and within columns, with undo after a deal is won or lost
- **Activities:** log calls, notes, emails and follow-ups on contacts and deals, each with a timeline

It runs on one computer, for one person, and works without the internet after setup. It's been tested on a Mac with Chrome, but not on Windows or Linux.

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

## Commands

Install Node.js 24 or later and uv first, then run these in the project folder:

- `npm run setup` installs everything. Run it once, with an internet connection
- `npm run dev` starts Accountable at http://127.0.0.1:5173. Ctrl+C stops it
- `npm test` runs all the tests, and fails if any of them fail. It needs Google Chrome and never touches your data
- `npm run seed` replaces everything with the sample data
- `npm run clear` removes everything

The first start adds sample data. Refresh the page after `seed` or `clear` if it's open.

## Your data

Everything is in one file, `data/accountable.db`, which isn't in Git. `seed` and `clear` first save a copy of it in `data/backups/`, named with the date and time, and print where it is.

To put a copy back:

1. Stop Accountable with Ctrl+C
2. If you want to keep what's there now, copy `data/accountable.db` somewhere else
3. Copy the file you want from `data/backups/` over `data/accountable.db`
4. Start it again with `npm run dev`
