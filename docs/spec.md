# Spec: Accountable

This document describes the whole product as it stands today: what it's for, what it does, how it works and how it looks. A change to the product updates this document too. The stack is in `docs/TECH_STACK.md` and the look follows the brand skill, `.claude/skills/brand/SKILL.md`.

## The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

It's for one salesperson, who uses it every day, first with the sample data to try it out and then with their own records. The rest of the sales team can't use it yet, and it connects to no other system.

Four things must always be excellent: a stunning dashboard, a smooth pipeline board, data that can be trusted and fast daily entry.

There are four kinds of record:

- **Organization:** a company we do business with. Name, website, industry and notes. It has many contacts and many deals.
- **Contact:** a person we deal with. Name, email, phone, job title, organization and status (Lead, Qualified or Customer). A lead is a contact with the Lead status, so there's no separate list of leads.
- **Deal:** a potential sale. Name, organization, main contact, stage (New, Qualified, Proposal, Negotiation, Won or Lost), value in US dollars, probability of close, and expected or actual close date.
- **Activity:** a note, call or email on a contact or a deal, with a description, the date it happened, and optionally a follow-up.

## Things to know

1. **Nothing backs up your records day to day.** Copies are saved only when you run `npm run seed` or `npm run clear`. The database is in the project folder, unencrypted, so deleting the folder deletes the records and the copies. Include `data/` in your computer's own backups before you rely on it.
2. **The drag-and-drop library is stable but quiet.** `@hello-pangea/dnd` suits this board best, but its last release was in February 2025. It's used in one file, so it can be replaced.
3. **The pipeline draws only the cards in view,** to stay quick with 1,000 deals. The browser's own Find can't see the rest. The search box on the Deals table can.
4. **The sample data gets old.** Its dates are set from the day it's loaded, so after a few weeks most follow-ups are overdue. `npm run seed` refreshes it, and replaces everything else too.
5. **It has been tested only on a Mac with Chrome.** The commands are written to work on Linux and Windows too.

## Requirements

### Everywhere

- **GEN-1** Five sections are always one click away: Dashboard, Organizations, Contacts, Deals and Pipeline. The app opens on the Dashboard.
- **GEN-2** Every page has its own address, so refresh, back, forward and bookmarks work. Going back to a table keeps its search, sorting, filter and page.
- **GEN-3** Every change is saved before the app says it's saved, and is still there after a refresh and a restart. If saving fails, the app says so in plain words, and what was typed is still there.
- **GEN-4** Money is shown in US dollars, as in `$48,000`. Dates are shown as `Dec 31, 2026`. The sides of the charts use short forms, such as `$20K` and `Dec`.
- **GEN-5** Every screen looks finished with no records: it says what will appear there and offers the button that adds the first one.
- **GEN-6** Everything works with the keyboard, including moving cards. Each page starts with a "Skip to the page" link. Color is never the only way something is shown.
- **GEN-7** A message at the bottom of the screen says what a change did, for 5 seconds, or what went wrong, for 10. Several can show at once, and each lasts its own time. One with an Undo button lasts 10 seconds. Ctrl+Z or Cmd+Z undoes the latest of those, but not while a field, form or dialog is in use.
- **GEN-8** The second half of a double click, or of Enter or Space pressed twice within half a second, does nothing if what's there now isn't what was pressed first. So it can't act on whatever moved into place. A click that only closed a calendar doesn't count as a first press, and separate clicks always count.
- **GEN-9** The app asks before losing what was typed: on closing a form, following a link, using the browser's Back button, or closing or refreshing the tab. In a dialog, any change counts, a half-typed date included. In the form for logging an activity, only a typed description or next step counts.
- **GEN-10** A page that can't load says why and offers "Try again". An address with nothing there says "Page not found", and a record that has gone says it no longer exists.
- **GEN-11** "Today" comes from the computer's clock. An app left open picks up a new day within a minute, or when its window is used again, and loads everything afresh.
- **GEN-12** Every page has a toggle between light and dark mode. Light is the default, whatever the device is set to. The browser remembers the choice, so it's still there after a reload, and a page in dark mode doesn't show light first. Each browser keeps its own, `127.0.0.1` and `localhost` count separately, and `npm run seed` and `npm run clear` leave it alone. Charts, dialogs and messages follow the mode.

### Forms

- **FORM-1** Adding and editing open in a dialog over the page. The first field is ready to type in, and Enter saves, once however often it's pressed. In notes, Enter starts a new line and Ctrl or Cmd with Enter saves. A problem is shown beside its field.
- **FORM-2** Names can be up to 200 characters, notes and activity descriptions 5,000, and other text 300. Spaces at either end are removed, and text that is only spaces counts as empty.
- **FORM-3** A value is whole US dollars from 0 to 999,999,999, typed as `48000`, `48,000` or `$48,000`. Cents are refused. A probability is a whole number from 0 to 100.
- **FORM-4** A date is typed a part at a time or picked from a calendar, and is from 2000 to 2100. An unfinished date, or a day that doesn't exist, is refused. Leaving the box moves such a day to the last one of its month, and the next save says there's no such date, once, so a day nobody has seen is never saved. A button to clear it appears as soon as any part is typed.
- **FORM-5** A website gets `https://` added if it has no scheme. Only `http` and `https` addresses that look like a website are accepted.
- **FORM-6** Two records can have the same name. The app doesn't look for duplicates.

### Tables: Organizations, Contacts and Deals

- **TAB-1** Each table has a search box that filters as you type, headings that sort when clicked, 50 rows to a page, an Add button, and Edit and Delete on every row. Clicking a row opens the record.

| Table | Columns | Search looks in |
|---|---|---|
| Organizations | Name, industry, website, contacts, deals, open pipeline value | Name, industry, website |
| Contacts | Name, status, organization, job title, email, phone, last activity | Name, organization, job title, email, phone |
| Deals | Name, organization, main contact, stage, value, probability, close date | Name, organization, main contact, stage |

  Last activity is the date of the latest note, call or email on the contact, or on a deal where they're the main contact. Stage changes don't count.

  Search ignores case and accents, and every word typed must be found somewhere in those columns. Tables start sorted by name. Blank cells sort last both ways, stages sort in pipeline order, and statuses sort as Lead, Qualified, Customer. Under the table is the range shown, such as "1 to 50 of 60". When nothing matches, the table says so and offers to show everything.

- **TAB-2** Contacts can be filtered by status: All, Lead, Qualified or Customer, each with its count. A contact added while a filter is on starts with that status. Otherwise it starts as a lead.
- **TAB-3** Deleting asks first and says exactly what will happen, with counts. For example: "Delete Maria Lopez? 2 linked deals will stay, without a main contact. 5 timeline entries will be deleted, including 1 open follow-up." If nothing else is affected, it says "Nothing else will change."

### Records

- **REC-1** Required fields: a name for an organization or contact, a name and stage for a deal. Everything else is optional, so a deal can have no organization or main contact.
- **REC-2** An organization's page shows its details, open pipeline value, contacts and deals, and can add a contact or deal already linked to it. Its website opens in a new tab.
- **REC-3** A contact's page shows their details, organization, deals and timeline, has the form for logging an activity, and can add a deal with them as main contact. Their email and phone open the computer's own apps.
- **REC-4** A deal's page shows its details, organization, main contact and timeline, has the form for logging an activity, and has a button for each stage to change it directly.
- **REC-5** Records can be edited and deleted from their own page as well as from the table.
- **REC-6** An organization or contact is chosen in a form by typing part of its name. A second detail tells apart two with the same name. Typing a whole name and moving on chooses it, if only one has it. A new name can be added there, and is created when the form is saved, so cancelling leaves nothing behind. A contact added this way is a lead in the deal's organization. Choosing a main contact fills in an empty organization with theirs.
- **REC-7** Deleting an organization unlinks its contacts and deals. Deleting a contact unlinks their deals, so past revenue still counts, and deletes the contact's own activities. Deleting a deal deletes its activities and stage changes.

### Deals and stages

- **DEAL-1** The usual probability of close is New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. A deal takes its new stage's probability whenever its stage changes. A probability set by hand lasts until then. Won and Lost are fixed at 100% and 0%.
- **DEAL-2** A deal that enters Won or Lost takes today as its close date, wherever the change is made, and the date can be edited afterwards. Forms fill in the date and probability as soon as a stage is chosen, so you can change them before saving and what you see is what's saved. Choosing the form's first stage again puts back what it had, and a date filled in for Won or Lost goes away if an open stage is chosen before saving.
- **DEAL-3** A Won or Lost deal must have a close date, and it can't be in the future.
- **DEAL-4** A deal that enters Won, including one added straight into Won, makes its main contact a customer, and the app says so. Nothing else changes a contact's status automatically.
- **DEAL-5** A deal moved back to an open stage keeps its close date. The contact's status stays as it is.
- **DEAL-6** Each change of stage adds one entry, such as "Moved from Proposal to Negotiation", to the timeline. These entries can't be edited or deleted, except by Undo (PIPE-7). Creating a deal, or reordering it within a column, adds none.
- **DEAL-7** An open deal is late from the day after its close date. It's marked "Late" in the table, on its page and on its card.

### Pipeline

- **PIPE-1** One column per stage, in order. Each card shows the deal's name, organization, value, probability and close date, and says when there's no organization, value or date.
- **PIPE-2** A card can be dropped anywhere in any column, and stays there after a refresh.
- **PIPE-3** The board shows the value and expected revenue of open deals. Each column shows its own value, expected revenue and number of deals. All of them change the moment a card is dropped.
- **PIPE-4** If a move can't be saved, the card and the totals go back and the app says why.
- **PIPE-5** Each column has an Add button that opens the deal form at that stage, and the page's "Add deal" button opens it at New. A new deal goes to the top of its column, and so does a deal whose stage was changed somewhere else.
- **PIPE-6** All six columns fit side by side on a screen 1280 pixels wide. Each column scrolls on its own.
- **PIPE-7** After a card is dropped into Won or Lost from another column, the message that appears has an Undo button for 10 seconds. Undo puts back the deal's stage, place, close date and probability and its main contact's status, and removes the timeline entry. If any of these has been changed again since the drop, nothing is undone and the app says why. One exception: a contact who has won another deal since the drop stays a customer, and the rest is undone. If that win is undone too, their status goes back to what it was before the first.
- **PIPE-8** A click or Enter opens a card's deal. Space picks a card up, the arrow keys move it, Space drops it and Escape puts it back. Each step is announced to screen readers.
- **PIPE-9** The board holds still while a card is being dragged. Moves are saved one at a time, in order. If the card to drop before has left that column in the meantime, nothing moves and the app says so.

### Activities and follow-ups

- **ACT-1** An activity is a note, call or email with a description and a date, which is today unless changed and can't be in the future. It belongs to one contact or one deal: the one it was logged on.
- **ACT-2** The form is open and ready at the top of each timeline, set to Call. A follow-up date can be picked or set with one click: Tomorrow, In 3 days or Next week, which is 7 days from today. Once there's a date, an optional "Next step" field appears, for what needs doing. Removing the date removes the next step.
- **ACT-3** Timelines run newest first by date, then by when each entry was logged.
- **ACT-4** A contact's timeline also has the activities and stage changes of every deal where they're currently the main contact, each labeled with the deal's name.
- **ACT-5** A follow-up is upcoming until its date has passed, then overdue, until it's marked done. It can be marked done from the dashboard and the timeline, and marked not done from the timeline. Marking one done on the dashboard takes it off the list, so the message has an Undo button. Giving a follow-up a new date opens it again.
- **ACT-6** Activities can be edited and deleted from the timeline. Deleting asks first, and says if an open follow-up goes too.

### Dashboard

- **DASH-1** The dashboard shows the figures and panels below. Every deal, contact and follow-up on it links to its page.
- **DASH-2** Its figures always match the records. Returning to it after any change shows the new figures.

| Figure or panel | Definition |
|---|---|
| Revenue won this month | Total value of Won deals with a close date this month, with last month's total beside it |
| Open pipeline | Total value of open deals, with how many there are and how many are late |
| Expected revenue | Each open deal's value times its probability, added up |
| Win rate | Won deals divided by won and lost deals, over the last 12 months, with both counts. "None yet" if nothing closed |
| Revenue won by month | Line chart, last 12 months |
| Deals won by month | Bar chart, last 12 months |
| Open pipeline by stage | Value, expected revenue and number of deals in each open stage |
| Sales funnel | Value that reached each stage, from New to Won, and the share that carried on from the stage before |
| Follow-ups | All that aren't done, overdue first and then by date. Each shows its next step, or the activity's description if it has none. Shows 8, with a button to show the rest |
| Recent activity | The latest 10 activities and stage changes |

- "Last 12 months" means this month and the 11 before it. Months with nothing in them show zero.
- The funnel covers open deals, plus deals won or lost in the last 12 months. An open or Won deal counts in its current stage and every stage before it. A Lost deal counts up to the stage it was in just before it was lost, or only in New if it was added as Lost, so the funnel shows where value drops out. If that stage was Won, it counts up to Negotiation, because Won is only for deals that are still won.
- A deal with no value counts as $0.
- Expected revenue is added up exactly and rounded once, at the end, with halves rounded up. The dashboard and the board use the same rule, so they always agree. Percentages also round halves up.
- **DASH-3** The top of the dashboard has today's date and a sentence about what needs attention, such as "3 follow-ups are overdue and 2 deals are running late."
- **DASH-4** Follow-ups are grouped under Overdue, Today, This week, Next week and Later, each with its count. Weeks run Monday to Sunday. A group with nothing in it is left out. An overdue one says how many days late it is.
- **DASH-5** With no organizations, contacts or deals, the dashboard says "A clean slate." and offers "Add contact".

### Data and commands

- **DATA-1** `npm run dev` starts the app. The first time, it loads the sample data. After that, it never adds or removes records.
- **DATA-2** `npm run seed` replaces everything with fresh sample data. `npm run clear` removes everything, and the app stays empty after a restart. Neither asks for confirmation.
- **DATA-3** Both save a dated copy first, such as `data/backups/accountable-2026-12-31-162045.db`, and print where it is. A copy never replaces another. If the copy fails, they stop and change nothing. If they fail partway, the old records are still there. If there's no database yet, they say there was nothing to copy. A database that can't be read, or was made by a different version, is left alone, and the command or the app stops and says where it is.
- **DATA-4** The sample data has about 25 organizations across at least 6 industries, 60 contacts and 50 deals. It covers every status and stage, wins in each of the last 12 months, losses, closings in the months ahead, 3 or more late deals, and both overdue and upcoming follow-ups. Every record is invented, and the same day always gives the same records.
- **DATA-5** The app can only be reached from the computer it runs on, by the names `127.0.0.1` and `localhost`, and it sends nothing to the internet.
- **DATA-6** `npm run setup` installs everything, once, with an internet connection. After that nothing needs the internet.

### Speed

Measured on the user's laptop with 1,000 organizations, 1,000 contacts, 1,000 deals and 5,000 activities.

- **PERF-1** Searching, sorting and filtering show results within 100 milliseconds.
- **PERF-2** Opening any page takes less than half a second.
- **PERF-3** A card follows the pointer smoothly (95% of frames within 25 milliseconds, none over 100) and is in place with new totals within 100 milliseconds of being dropped.
- **PERF-4** From the Contacts table, adding a contact takes one click, typing and Enter. From a contact's or deal's page, logging a call with a follow-up takes typing and two or three clicks.

## Design: how it works

### Parts

```
Browser: React app  ->  Vite (port 5173)  ->  /api  ->  FastAPI (port 8000)  ->  data/accountable.db
```

```
package.json, pyproject.toml, uv.lock
backend/    API, rules, dashboard figures, sample data, seed and clear commands, tests
frontend/   React app and its unit tests
e2e/        browser tests
data/       the database and its backups, never committed
```

Both servers listen only on `127.0.0.1`. If a port is taken, startup stops and says which one.

### Main choices

| Choice | Why, and what was passed over |
|---|---|
| All business rules live in the backend | Stage, close date, customer and late rules give the same result from the board, the forms and the API. The board repeats the move rules in the browser only to show a move before it's saved |
| Tables load all their rows, then search and sort in the browser | Instant at 1,000 records. Searching on the server would be needed at around 10,000 |
| The Deals table and the board share one list of deals | They can't disagree |
| A card's place is saved as "just before this other card" | Correct even if the list on screen is slightly out of date. Saving a row number isn't |
| Values are whole US dollars, stored as integers | No rounding errors |
| Dates are stored without a time | No time zone errors, and one less field to fill in |
| An edit sends only what changed | A change made elsewhere to another field isn't overwritten. A change of stage always sends its probability and close date with it |
| The light or dark choice is kept in the browser, not the database | No API or database change. A database change would need a way to upgrade an existing database, and there's none |
| A one-row table marks the database as set up | The app can tell an empty database from a new one. It's written in the same transaction as the sample data or the clearing |

### Rules the code keeps

- Each endpoint saves inside its own function, so a change is committed before the reply is sent. It isn't committed from a FastAPI `yield` dependency, which runs after the reply.
- SQLite is opened with `autocommit=False`, without which a failed first start leaves empty tables behind.
- Record numbers are never reused, so an old address can't open somebody else's record.
- Stored values are the words on screen: the stages, statuses and activity types.
- "Today" comes only from the backend. The frontend never asks the browser for the date.
- The backend does the checking, and forms show the messages it returns. The frontend checks only what it must turn into a number or a date.
- After any change, everything on screen is loaded again and other saved lists and figures are dropped.
- Loading retries for about 3 seconds, which covers the backend starting after the frontend. Saving never retries by itself.
- Loading and saving still run when the browser says it's offline. FastAPI's `/docs` pages are off, because they load from another site.
- `pipeline.py` is the only code that changes a deal's stage or place, or a contact's status after a win.
- `Board.tsx` is the only file that imports the drag library.
- `theme.css` is the only file with color codes. It holds both modes' colors as tokens, and no screen styles dark mode for itself.

### Libraries

| Job | Library |
|---|---|
| Pages, data | React Router, TanStack Query |
| Tables | TanStack Table 9 |
| Long pipeline columns | TanStack Virtual, which draws only the cards in view. The drag library recommends this above 500 cards |
| Charts | Recharts 3 |
| Board | `@hello-pangea/dnd`, made for this kind of board, with keyboard support. `@dnd-kit/core` was last released in 2024, and its replacement hasn't reached version 1 |
| Dialogs, pickers, dates | React Aria Components, `@internationalized/date` |
| Forms, messages | React Hook Form, Sonner |
| Styling, icons, fonts | Tailwind CSS 4, Lucide, Fontsource (fonts bundled, so they work offline) |
| Starting both servers | concurrently |

TypeScript is 6.0, not 7: `typescript-eslint`, the usual tool for checking TypeScript code, doesn't support 7 yet. TanStack Table 9 is a recent major version, so check its current documentation when working on tables.

### Data

| Table | Fields |
|---|---|
| `organizations` | id, name, website, industry, notes |
| `contacts` | id, name, email, phone, job_title, organization_id, status |
| `deals` | id, name, organization_id, main_contact_id, stage, value, probability, close_date, position |
| `activities` | id, type, contact_id or deal_id, description, happened_on, follow_up_on, next_step, done |
| `stage_changes` | id, deal_id, from_stage, to_stage, changed_on, and what Undo needs: the previous close date, probability and position, the position set, and the contact a win changed with their previous status |
| `app_info` | one row: schema version, date set up |

- Every record except `app_info` also has `created_at`, which puts entries from the same day in order.
- `position` is a decimal number, and lower is higher on the board.
- The database enforces the rules it can: the links between records and what happens on delete, exactly one of contact or deal on an activity, valid stages, statuses and types, probability from 0 to 100, and values of zero or more.
- SQLite ignores links unless told otherwise. They're turned on for every connection with Python's `setconfig(SQLITE_DBCONFIG_ENABLE_FKEY, True)`, which needs no raw SQL.
- Copies are made with SQLite's own backup function, so they're complete even if the app is running.

### API

All under `/api`, in JSON.

| Endpoint | Does |
|---|---|
| `GET /meta` | Today's date and the stages |
| `GET`, `POST` on `/organizations`, `/contacts`, `/deals` | List all, add one |
| `GET`, `PATCH`, `DELETE` on `/organizations/{id}` and the others | Open, change the fields sent, delete. An organization comes with its contacts and deals, and a contact with their deals |
| `GET /{type}/{id}/delete-preview` | Counts for the delete message |
| `POST /deals/{id}/move` | Takes a stage and the card to go before, or none for the end of the column |
| `POST /deals/{id}/undo-move` | Reverses the deal's latest change of stage, if it was into Won or Lost and nothing it set has changed since |
| `GET /contacts/{id}/timeline`, `GET /deals/{id}/timeline` | Activities and stage changes, newest first |
| `POST /activities`, `PATCH`, `DELETE /activities/{id}` | Log, edit or mark done, delete |
| `GET /dashboard` | Every dashboard figure in one reply |

Each change is one transaction, so a move to Won saves the stage, date, probability, place, timeline entry and contact status together or not at all. Errors are `{message, fields}`, with a plain message for each field shown beside it: 422 for invalid input, 404 for a missing record, 409 when something changed first, and 500 for anything unexpected.

### Testing

`npm test` runs type checks, unit tests with Vitest and pytest, and end-to-end tests with Playwright in Chrome. Unit test coverage under 80% fails it, on either side. `npm run check` adds formatting, lint, type and secret checks to it.

- The database's location, both ports, the date and Vite's cache can be set with `ACCOUNTABLE_DB`, `ACCOUNTABLE_API_PORT`, `ACCOUNTABLE_WEB_PORT`, `ACCOUNTABLE_TODAY` and `ACCOUNTABLE_VITE_CACHE`, so tests use their own and can run while the app is open.
- Rules that depend on "today" take it as an input, so month ends and late dates can be tested.
- Expected revenue is worked out in both Python and TypeScript, so both are tested with the same cases, in `backend/tests/expected_revenue_cases.json`.
- A test-only generator makes the 1,000-record database for the speed tests. They run last, on their own, with limits three times higher where `CI` is set.
- Any error in the browser's console fails an end-to-end test, unless the test expects it.
- Passing tests is necessary, but not enough. A screen that changes is also used in a real browser and checked by eye.

## Design: how it looks

### The Day sheet

The look follows `docs/mockups/mockup-2-day-sheet.html`, with its two screenshots beside it. It was chosen because it shows the most information at once: follow-ups, the main figures and the charts sit side by side, and a pipeline column fits about 8 cards on a laptop screen. It has a light and a dark mode (GEN-12), for a laptop or desktop screen. The mockup shows light mode.

- Narrow navigation on the left, with an icon and a label for each section. The light and dark toggle is at the bottom of it, with an icon and a label naming the mode it switches to: "Dark mode" or "Light mode". The logo keeps its Midnight square in both modes.
- The dashboard opens with the sentence in large type. Follow-ups are on the left at reading size, with recent activity below them. The figures and charts are on the right.
- Color stays quiet. On the dashboard and pipeline, stage colors appear only in the charts and as a small square beside each column's name. Tables and record pages use small colored labels for stage and status.
- Pipeline cards are small and all the same height, with three lines: name, then organization and probability, then value and close date.
- When a name or value doesn't fit on a card, it's cut short, and the full text shows on hover.

Where the mockup and this document differ, this document wins. The mockup's records are invented, and its buttons and dragging don't work. The other two mockups, Flow and Blocks, were not chosen.

### Color

| Use | Light mode | Dark mode |
|---|---|---|
| Page, panels and cards | `#F0F4F5`, white. Panels are rounded, with no outline | `#04232E`, black. The same shape |
| Pipeline columns, behind the cards | `#E3EAEC` | `#0D3644` |
| Text, quieter text | Midnight `#073B4C`, `#4A6B78` | Sea Mist `#CDD8DB`, `#94AEB7` |
| Main button | Sea Green `#06D6A0` with Midnight text. One per screen area | The same |
| New, and Lead | Sea Green, Midnight text | The same |
| Qualified, for deals and contacts | Marigold `#FFC145`, Midnight text | The same |
| Proposal | Coral `#F78C6B`, Midnight text | The same |
| Negotiation | Cerulean `#118AB2`. With small text: `#0E7497`, white text | The same |
| Won, and Customer | Midnight, white text | Sea Mist, Midnight text |
| Lost | Sea Mist `#CDD8DB`, Midnight text | `#3E5C68`, Sea Mist text |
| Late, overdue, errors, delete | Raspberry `#EF476F`. With small text: `#C2224C`, white text | The same. Raspberry text on a dark background is `#FF7A96` |
| Links | `#0E7497` | `#4FC3E8` |
| Field outlines | `#708A95` | The same |
| Messages, chart tooltips, and the chosen filter, type or date | Midnight, white text | Sea Mist, Midnight text |
| Calendars and pick lists | White | `#0D3644`, to stand out from a black panel or dialog |

In each mode, a stage has the same color on every screen. Cerulean and Raspberry are darkened behind small text and on buttons, because white on the exact colors has a contrast of 4.0 and 3.6. In both modes, all the small-text pairs above reach at least 4.5. Charts, icons and large areas use the exact colors.

### Type

- **Instrument Sans** for headings, labels and body text.
- **JetBrains Mono** for money, percentages, dates and counts, lined up on the right in tables.
- **Instrument Serif** in one place: the sentence at the top of the dashboard.

### Charts

- Charts of won deals use the Won color: Midnight, or Sea Mist in dark mode. A Sea Green line would be too faint on white, with a contrast of 1.9. The revenue line has a light fill, and marks this month with a dot and its total.
- Sea Green, Marigold and Coral are pale against white, and Marigold and Coral look alike. So every stage in a chart has its name and value written beside it, with a gap between neighbors.
- In each open stage's bar, the part that's expected is in the stronger color. In dark mode the rest of the bar is a dim shade of that color, so the expected part still stands out.
- Hovering over a month, or reaching it with the arrow keys, shows exact figures. Grid lines are faint, and no chart has two vertical scales.
- Each chart's figures can also be read by a screen reader.

### Screens

Dashboard:

```
[nav]  Thursday, Dec 31, 2026
       4 follow-ups are overdue and 3 deals are running late.

       [ Follow-ups             ] [ Revenue won this month | Revenue won by month  ]
       [   Overdue              ] [ Open pipeline          | (line)                ]
       [   Today                ] [ Expected revenue       |                       ]
       [   Next week            ] [ Win rate               |                       ]
       [   Show all 11          ] [ Deals won by month     ] [ Open pipeline       ]
       [ Recent activity        ] [ (bars)                 ] [ by stage            ]
       [                        ] [ Sales funnel                                   ]
```

Pipeline:

```
[nav]  Pipeline                    Open pipeline $525,300   Expected revenue $228,565   [ Add deal ]

       New  8        +  Qualified  6  +  Proposal  5   +  Negotiation  5  +  Won  20   +  Lost  12  +
       $136,800         $106,000         $129,000         $153,500           $415,500     $233,000
       $13,680 expected $31,900 expected $64,500 expected $118,485 expected  ...          ...
       [ card ]         [ card   Late ]  [ card ]         [ card ]           [ card ]     [ card ]
```

Contact page (a deal's page is the same shape, with its stage buttons on top):

```
Maria Lopez  (Customer)                                     [ Edit ] [ Delete ]

[ Details             ]   [ Log:  Call | Note | Email                         ]
[ Organization        ]   [ What happened?                                    ]
[ Deals               ]   [ Follow up: Tomorrow | In 3 days | Next week | Pick ]
                          [ Next step (optional)                        ]

                          Timeline
                          Dec 30  Call   Agreed the new price
                          Dec 28  Stage  Moved from Proposal to Negotiation
                                         Harbor Foods renewal
```

- Cards with a late deal have a Raspberry "Late" label with an icon.
- Movement is brief and only where it helps: a card lifting and settling, and a dialog opening. It's turned off for people whose computer asks for reduced motion.

### Words

Plain and short, with no exclamation marks. Buttons say what they do: "Add contact", "Log call", "Delete deal".

| Moment | Words |
|---|---|
| A deal is won | Harbor Foods renewal won. Maria Lopez is now a customer. [Undo] |
| No contacts yet | No contacts yet. Add the people you deal with, starting with your next call. |
| Nothing found | No deals match "harbor". |
| Saving failed | This change wasn't saved. Check that Accountable is still running, then try again. |
| Leaving with text typed | Leave without saving? What you typed will be lost. |

## Not in the product

Sign-in, user accounts or several users, and a record of who did what. Running anywhere but this computer. Phone layouts. Following the device's own dark mode setting. AI features. Email, calendar or phone integrations. Currencies other than US dollars. Reports beyond the dashboard. Tags or custom fields. Changing the pipeline stages. Importing or exporting data. A restore command (the steps for putting a copy back are in `docs/STATUS.md`). Finding duplicates, and deleting several records at once.
