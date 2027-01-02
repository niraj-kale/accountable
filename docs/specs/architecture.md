# Design: how it works

## Parts

```
On your computer:  React app  ->  Vite (port 5173)  ->  /api  ->  FastAPI (port 8000)  ->  Supabase Postgres, or data/accountable.db
On Render:         React app  ->  FastAPI (built files and /api)  ->  Supabase Postgres
Sign-in:           React app  ->  Supabase Auth
```

```
package.json, pyproject.toml, uv.lock, render.yaml
backend/    API, rules, dashboard figures, sample data, seed and clear commands, tests
frontend/   React app and its unit tests
e2e/        browser tests
data/       the SQLite database and its backups, never committed
```

On your computer both servers listen only on `127.0.0.1`. If a port is taken, startup stops and says which one. On Render, FastAPI listens on the port Render gives it.

## Main choices

| Choice | Why, and what was passed over |
|---|---|
| All business rules live in the backend | Stage, close date, customer and late rules give the same result from the board, the forms and the API. The board repeats the move rules in the browser only to show a move before it's saved |
| The browser talks to Supabase only to sign in | Every record goes through the backend, which holds the rules |
| The backend takes the person from the token, never from the request | Nobody can act under another name |
| The frontend's two Supabase settings are built into it | No API route has to answer someone who isn't signed in. `DATABASE_URL` never reaches the browser |
| Tests sign in against a local stand-in for Supabase Auth, named by `SUPABASE_URL` | The app has no switch that turns sign-in off |
| Tables load all their rows, then search and sort in the browser | Instant at 1,000 records. Searching on the server would be needed at around 10,000 |
| The backend matches the top bar's search words itself | SQLite and Postgres fold case and accents differently |
| The Deals table and the board share one list of deals | They can't disagree |
| A card's place is saved as "just before this other card" | Correct even if the list on screen is slightly out of date. Saving a row number isn't |
| Values are whole US dollars, stored as integers | No rounding errors |
| Dates are stored without a time | No time zone errors, and one less field to fill in |
| An edit sends only what changed | A change made elsewhere to another field isn't overwritten. A change of stage always sends its probability and close date with it |
| The theme choice is kept in the browser, not the database | It belongs to a screen, and the sign-in screen needs it before anyone is known |
| A one-row table marks the database as set up | The app can tell an empty database from a new one. It's written in the same transaction as the sample data or the clearing |

## Rules the code keeps

- Every API route checks the token's signature (ES256 or RS256, with Supabase's published keys), expiry, issuer and audience, with 10 seconds of leeway, and refuses with 401. If the keys can't be fetched it answers 500, never 401, so a working sign-in doesn't look ended.
- Text with a NUL character is refused, and an id too large for the database is "not found", so neither reaches Postgres as an error.
- Each write adds or updates the person's `users` row, with an empty email if the token has none.
- The built frontend is served only if it exists when the app starts. Any other address outside `/api` gets `index.html`.
- Row level security is on for every table in Postgres, with no policies, so the publishable key can't read or change them through Supabase's Data API. The backend connects as the tables' owner.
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

## Libraries

| Job | Library |
|---|---|
| Pages, data | React Router, TanStack Query |
| Tables | TanStack Table 9 |
| Long pipeline columns | TanStack Virtual, which draws only the cards in view. The drag library recommends this above 500 cards |
| Charts | Recharts 3 |
| Board | `@hello-pangea/dnd`, made for this kind of board, with keyboard support. `@dnd-kit/core` was last released in 2024, and its replacement hasn't reached version 1 |
| Dialogs, pickers, dates | React Aria Components, `@internationalized/date` |
| Forms, messages | React Hook Form, Sonner |
| Styling, icons, fonts | Tailwind CSS 4, Lucide, Fontsource (fonts bundled, so nothing loads from another site) |
| Sign-in in the browser | `@supabase/supabase-js`, which also renews tokens |
| Checking tokens | PyJWT |
| Postgres | psycopg |
| Starting both servers | concurrently |

TypeScript is 6.0, not 7: `typescript-eslint`, the usual tool for checking TypeScript code, doesn't support 7 yet. TanStack Table 9 is a recent major version, so check its current documentation when working on tables.

## Data

| Table | Fields |
|---|---|
| `organizations` | id, name, website, industry, notes, created_by, updated_by |
| `contacts` | id, name, email, phone, job_title, organization_id, status, created_by, updated_by |
| `deals` | id, name, organization_id, main_contact_id, stage, value, probability, close_date, position, created_by, updated_by |
| `activities` | id, type, contact_id or deal_id, description, happened_on, follow_up_on, next_step, done, created_by, updated_by |
| `stage_changes` | id, deal_id, from_stage, to_stage, changed_on, created_by, and what Undo needs: the previous close date, probability and position, the position set, and the contact a win changed with their previous status |
| `users` | id from Supabase Auth, name and email as last seen in their token |
| `app_info` | one row: schema version, date set up |

- Every record except `app_info` also has `created_at`, which puts entries from the same day in order.
- `created_by` and `updated_by` point to `users`. `created_by` is empty for sample records, and `updated_by` until someone changes the record.
- `position` is a decimal number, and lower is higher on the board.
- The database enforces the rules it can: the links between records and what happens on delete, exactly one of contact or deal on an activity, valid stages, statuses and types, probability from 0 to 100, and values of zero or more.
- SQLite ignores links unless told otherwise. They're turned on for every connection with Python's `setconfig(SQLITE_DBCONFIG_ENABLE_FKEY, True)`, which needs no raw SQL.
- Copies of a SQLite file are made with SQLite's own backup function, so they're complete even if the app is running.

## API

All under `/api`, in JSON, and all need a signed-in person's token.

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
| `GET /search?q=` | The matching organizations, contacts and deals, for the top bar |

Each change is one transaction, so a move to Won saves the stage, date, probability, place, timeline entry and contact status together or not at all. Errors are `{message, fields}`, with a plain message for each field shown beside it: 401 for no valid token, 422 for invalid input, 404 for a missing record, 409 when something changed first, and 500 for anything unexpected. A database error is logged by its kind and where it happened, never with its message or parameters, which can quote a record.

## Testing

`npm test` runs type checks, unit tests with Vitest and pytest, and end-to-end tests with Playwright in Chrome. Unit test coverage under 80% fails it, on either side. `npm run check` adds formatting, lint, type and secret checks to it.

- The database's location, both ports, the date and Vite's cache can be set with `ACCOUNTABLE_DB`, `ACCOUNTABLE_API_PORT`, `ACCOUNTABLE_WEB_PORT`, `ACCOUNTABLE_TODAY` and `ACCOUNTABLE_VITE_CACHE`, so tests use their own and can run while the app is open.
- Tests use SQLite and the stand-in sign-in whatever `.env` says, so they never touch Supabase and CI needs no secrets.
- Every unit test runs in under a second on the development computer, because CI's machine is much slower.
- Rules that depend on "today" take it as an input, so month ends and late dates can be tested.
- Expected revenue is worked out in both Python and TypeScript, so both are tested with the same cases, in `backend/tests/expected_revenue_cases.json`.
- A test-only generator makes the 1,000-record database for the speed tests. They run last, on their own, with limits three times higher where `CI` is set.
- Any error in the browser's console fails an end-to-end test, unless the test expects it.
- Passing tests is necessary, but not enough. A screen that changes is also used in a real browser and checked by eye.
