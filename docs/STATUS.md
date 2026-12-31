The MVP is built, following `docs/plan.md`. The chosen look is the Day sheet mockup, `docs/mockups/mockup-2-day-sheet.html`.

What works:

- **Dashboard:** follow-ups, recent activity, the main figures, and charts of revenue, deals won, the open pipeline and the sales funnel
- **Organizations, contacts and deals:** add, search, sort, open, edit and delete, each with its own page showing what it's linked to
- **Pipeline:** drag deals between and within columns, with undo after a deal is won or lost
- **Activities:** log calls, notes, emails and follow-ups on contacts and deals, each with a timeline

It runs on one computer, for one person, and works without the internet after setup. It's been tested on a Mac with Chrome, but not on Windows or Linux.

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
