# Plan: sign-in, search and a user menu

Builds AUTH-1 to AUTH-9, FIND-1 to FIND-6, GEN-1, GEN-11, GEN-12 and DATA-2 to DATA-10, to meet `intent.md`. The spec already describes the product after this change. Where this plan picks something the spec doesn't say, the spec is updated in the same phase.

## Files that change

Each file belongs to one part, so a different agent can build each part. A part's agent may edit its own files again in a later phase. No agent edits another part's files: it asks the owner.

### Part A: backend (data, sign-in, who, commands, hosting)

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | Add `psycopg[binary]`, `pyjwt[crypto]` and `alembic`, pinned. New description |
| `backend/accountable/settings.py` | Adds `database_url`, `supabase_url`, `publishable_key`, `on_render`, `dist_path` (`ACCOUNTABLE_DIST`, else `frontend/dist`). Reads `.env` at the repo root with a few lines of its own. A variable that is set, even to nothing, wins over `.env`. An empty `DATABASE_URL` means SQLite |
| `backend/accountable/db.py` | `Database` takes a SQLite path or a Postgres URL. Rewrites `postgresql://` to `postgresql+psycopg://`, with `pool_pre_ping` and a 10 second connect timeout. A `name` for messages that never holds the password |
| `backend/accountable/tables.py` | `users` (id as a 36 character string, name, email, created_at). `created_by` and `updated_by` on the four record tables, `created_by` on `stage_changes`. Ids and links are `BigInteger`, with an `Integer` variant for SQLite, so a huge number in an address stays "not found" on Postgres. `SCHEMA_VERSION = 2` |
| `backend/accountable/migrate.py` (new) | Version 1 to 2, using Alembic's `Operations` on our own connection. Columns are added with `inline_references=True`. No table is rebuilt |
| `backend/accountable/store.py` | Migrates a version 1 database, after copying a SQLite file. Turns row level security on for every table in Postgres. `seed` and `clear` leave `users` alone and copy nothing on Postgres |
| `backend/accountable/auth.py` (new) | `Person(id, name, email)`. A dependency `CurrentPerson` that checks the token with the keys at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`: ES256 or RS256, expiry, issuer `<SUPABASE_URL>/auth/v1`, audience `authenticated`, 10 seconds of leeway. Name from `user_metadata`: `display_name`, `full_name`, then `name` |
| `backend/accountable/who.py` (new) | `remember(conn, person)` adds or updates the person's `users` row inside each write. `display(name, email)` is the name, or else the email |
| `backend/accountable/main.py` | The check on the whole `/api` router. Includes the search router (phase 2). Allows `RENDER_EXTERNAL_HOSTNAME` as a host. Serves the built frontend, with `index.html` for any other address outside `/api` |
| `backend/accountable/__main__.py` | Stops and names a missing `SUPABASE_URL` or `SUPABASE_PUBLISHABLE_KEY`. `seed` and `clear` ask for `replace` or `delete` on Postgres. No terminal counts as no answer, so a piped word changes nothing. On Render, listens on `0.0.0.0:$PORT` |
| `backend/accountable/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `links.py`, `pipeline.py` | Stamp `created_by` and `updated_by` (AUTH-7) |
| `backend/accountable/timeline.py`, `schemas.py` | Rows carry `added_by` and `changed_by`. Timeline entries carry `added_by`. Text with a NUL character is refused, because Postgres can't store it |
| `backend/tests/conftest.py`, `helpers.py`, existing `test_*.py` | Tests set `DATABASE_URL` to nothing and a test `SUPABASE_URL`, make their own signing key, and send a token |
| `backend/tests/test_auth.py`, `test_who.py`, `test_migrate.py`, `test_settings.py`, `test_serving.py` (new) | See Proof |

Rules for stamping:

- An edit that sends no changes stamps nothing.
- A move stamps the deal, also within one column. Other cards renumbered to make room aren't stamped.
- A win stamps the contact only if it made them a customer.
- Undo stamps the deal, and the contact if their status is put back.
- A record created from another record's form is added by the same person.
- Unlinking by a delete stamps nothing.

### Part B: search

| File | Change |
|---|---|
| `backend/accountable/search.py` (new) | `GET /search?q=`, at most 200 characters. Replies `{organizations, contacts, deals}`, each `{items: [{id, name, detail}], more}`. Splits `q` into words, drops accents and case, matches names only, sorts by simplified name then id, takes 5. No words gives empty groups |
| `backend/tests/test_search.py` (new) | See Proof |
| `frontend/src/features/search/SearchBox.tsx`, `useSearch.ts` (new) | `<SearchBox />`, no props. A React Aria `ComboBox` labelled "Search organizations, contacts and deals", with three sections, "N more" lines, and the FIND-5 message. Keeps the last results while the next load |
| `frontend/src/features/search/SearchBox.test.tsx` (new) | See Proof |

### Part C: user menu and theme

| File | Change |
|---|---|
| `frontend/src/features/account/UserMenu.tsx` (new) | `<UserMenu />`, no props. A React Aria menu: initials button, name and email, Light, Dark, System, "Sign out". Uses `useSession()` and `somethingToLose()` from part D, and asks with `LeaveQuestion` |
| `frontend/src/lib/person.ts` (new) | `initials(name: string \| null, email: string): string` (AUTH-4), in capitals |
| `frontend/src/lib/theme.ts` | `type Theme = 'light' \| 'dark' \| 'system'`, `savedTheme()`, `chooseTheme()`, and a listener for the device's setting. Same storage key, so a saved choice is kept. Anything else means System |
| `frontend/index.html` | The first-paint script follows the device unless `light` or `dark` is saved |
| `frontend/src/features/account/UserMenu.test.tsx`, `lib/person.test.ts`, `lib/theme.test.ts` | See Proof |
| `frontend/src/components/ThemeToggle.tsx` | Deleted, in the same step in which part D removes its import |

### Part D: frontend sign-in and app frame

| File | Change |
|---|---|
| `frontend/vite.config.ts` | Puts exactly `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` into the app, from the environment or `../.env`, with no `envPrefix`, so nothing else in `.env` can reach the browser. Unit tests get fixed fake values. A build without them fails |
| `frontend/src/auth/supabase.ts`, `session.tsx`, `SignIn.tsx`, `SignInGate.tsx` (new) | The client (`storageKey: 'accountable-auth'`), `useSession(): { email, name, signOut() }`, the sign-in screen, and what decides between it and the app |
| `frontend/src/main.tsx`, `routes.tsx` | The gate wraps the app. The address isn't changed |
| `frontend/src/api/client.ts` | Sends the token. On 401 for the token still in use, marks the sign-in as ended |
| `frontend/src/api/types.ts` | `added_by`, `changed_by` |
| `frontend/src/components/Attribution.tsx` (new), `RecordPage.tsx`, `features/activities/Timeline.tsx` | "Added by Sam Reed. Last changed by Jo Park.", either half left out when empty. Each timeline entry shows who |
| `frontend/src/components/LeaveGuard.tsx` | Exports `somethingToLose(): boolean` |
| `frontend/src/components/TopBar.tsx` (new), `Shell.tsx` | The bar holds `SearchBox` (phase 2) and `UserMenu` (phase 3). The toggle leaves the navigation (phase 3) |
| `frontend/src/features/pipeline/PipelinePage.tsx` | The board's height allows for the top bar |
| `frontend/src/test-setup.ts`, `test-utils.tsx`, existing tests beside these files, new `*.test.tsx` for the new ones | A fake signed-in client, and a `matchMedia` stand-in |

### Part E: end-to-end tests, tooling and deployment

| File | Change |
|---|---|
| `package.json`, `frontend/package.json`, `package-lock.json` | Add `@supabase/supabase-js`, pinned. Scripts `build`, `start`, `dev:test` |
| `e2e/supabase-stand-in.ts` (new) | Node only. Password and refresh sign-in, user, logout, and the public key, with a key made at start. One invented person, and a second with no name. A way for tests to end a sign-in |
| `e2e/dev-test.ts` (new) | `npm run dev:test`: the stand-in on port 54329, `DATABASE_URL` empty, SQLite at `data/test/accountable.db`, then the backend and Vite |
| `e2e/app.ts`, `playwright.config.ts` | Starts the stand-in for each worker and signs in through saved browser state. `signedIn: false` for the sign-in tests. "Backend is up" accepts a 401 |
| `e2e/auth.spec.ts`, `search.spec.ts`, `menu.spec.ts`, `build.spec.ts` (new), existing `*.spec.ts`, `helpers.ts`, `contrast.ts` | See Proof. `theme.spec.ts` moves to the menu |
| `render.yaml` (new) | One free web service, Python runtime, build `npm run setup && npm run build`, start `npm start`. The three settings are `sync: false`. Node and Python versions set |
| `.gitleaks.toml` | Skips `frontend/dist/`, `test-results/`, `playwright-report/` and `.playwright-mcp/`, which hold the publishable key or stand-in tokens |
| `.claude/agents/ui-check.md`, `.claude/hooks/read-only.mjs` | ui-check runs `npm run dev:test`, signs in as the invented person, and uses the menu for the theme. If a real `npm run dev` holds the port, it stops and says so |

### Part F: documents (the lead)

`docs/spec.md`, `docs/specs/architecture.md`, `data.md` and any other area file a choice here affects, `docs/TECH_STACK.md` (Supabase and Render are now, not later, and the one raw SQL statement), `docs/STATUS.md` (including the Supabase setup steps).

## Order of work

Tests come first in each step, and are seen to fail. Each phase ends with `npm run check` passing and one commit.

### Phase 1: sign-in and the database

1. E adds the npm dependency, and A the Python ones. Check Alembic, PyJWT, psycopg and supabase-js against their current documentation.
2. A: settings and `db.py`, then tables, migration and store.
3. A: `auth.py` and the check on `/api`, with the test key. Existing backend tests pass with a token.
4. A: `who.py`, stamping, and the new reply fields.
5. A: the `seed` and `clear` confirmation.
6. E: the stand-in, `dev:test` and the fixtures. It must follow the token shape in step 3: `sub`, `email`, `user_metadata`, `iss`, `aud`, `exp`.
7. D: the sign-in screen, token sending, the cover for an ended sign-in, and who added each record.
8. A and E: serving the built frontend, `build`, `start`, `render.yaml`.
9. E: `auth.spec.ts`, `build.spec.ts`, ui-check changes. F: documents.
10. The user sets up Supabase (below), then the manual checks run, before search starts. A Postgres problem is cheapest to fix here.

Steps 2 to 5 (A) and 6 (E) can run side by side. Step 7 needs 6 to be seen working.

The user's part, which no agent can do, because agents don't read or write `.env`:

- Turn sign-up off in Supabase, and add the people with their names.
- Confirm the project signs tokens with an asymmetric key (ES256). The backend has no setting for the old shared secret.
- Write `.env`. `DATABASE_URL` is the **session pooler** string, with special characters in the password percent-encoded.

### Phase 2: search

1. B: `search.py` and its tests. A includes the router.
2. B: `SearchBox` and its tests.
3. D: `TopBar` with the search box, and the pipeline's height.
4. E: `search.spec.ts`, the speed and screen tests. F: documents.

### Phase 3: the user menu

1. C: `person.ts`, the three-way theme, the script in `index.html`.
2. C: `UserMenu` and its tests.
3. D and C together: the menu goes into the top bar, and the toggle is removed.
4. E: `menu.spec.ts`, rewritten theme tests, ui-check's theme steps. F: documents.

### Close

Run ui-check, then the manual checks again, then deploy to Render. Review follows `docs/REVIEW.md`, then `docs/IMPROVE.md`, then the merge.

## Risks

| Risk | What guards against it |
|---|---|
| A test, agent or command touches the team's records | Tests and `dev:test` set `DATABASE_URL` to nothing, and `conftest.py` stops if it isn't. `seed` and `clear` need a word typed at a terminal |
| Postgres behaves differently from SQLite, and no test runs on it | Nothing NUL or oversized reaches it. The manual checks cover every kind of write |
| Render has no IPv6, and Supabase's direct address is IPv6 only. The transaction pooler also breaks psycopg's prepared statements | Use the session pooler string. Check from Render at the first deploy |
| The publishable key can read tables through Supabase's Data API | Row level security on every table, tested with that key by hand. It needs one raw `ALTER TABLE` statement, which SQLAlchemy has no construct for |
| An upgrade that rebuilds a SQLite table would cascade-delete timelines | Add columns only. A test upgrades a full version 1 database and counts every table |
| An open form dialog makes everything outside it unreachable, including a sign-in cover | The cover is itself a React Aria modal, opened on top. Tested with a dialog open |
| A different person signs in on the cover and sees or saves the last person's typing | The app is rebuilt when the person's id changes |
| Supabase can't be reached, and a working sign-in looks ended | A failed key fetch is a 500 with "Sign-in can't be reached", never a 401. A failed token renewal keeps the session |
| Enter is pressed before results for the typed text arrive, and opens an older result | Enter acts only on results for the text now in the box. Tested |
| Supabase's dashboard may not offer a way to set a person's name | Check in phase 1. If it doesn't, write down the SQL editor step in `docs/STATUS.md` |
| People can change their own name by calling Supabase, and a name changed in the dashboard shows only after their next save | Accepted |
| A laptop and Render writing to one database aren't held back by the in-process lock | Accepted. The last save wins |
| Render's build may lack Node, or `npm ci` may fail on the lefthook install | First deploy shows it. Fix in `render.yaml` |
| The top bar takes height from the board | Judge from the screenshots |
| `.env` reading is written twice, in Python and Vite | Only plain `NAME=value` lines are supported, quotes optional |
| New tests break the one second limit | Run `pytest --durations=10` and read Vitest's timings at the end of each phase |

### New dependencies

| Library | Why not without it |
|---|---|
| `@supabase/supabase-js` | Signs in, stores the session and renews tokens |
| `pyjwt[crypto]` | Checking a signature by hand isn't safe |
| `psycopg[binary]` | SQLAlchemy needs a driver for Postgres |
| `alembic` | Adds columns to an existing database without raw SQL, on both databases. Used only for its operations, with no migration folder |

## Proof

### Unit tests, backend (pytest)

Phase 1:

1. Every route in `app.routes` under `/api` answers 401 with no token. Listed from the app, so a new route is covered.
2. 401 for an expired token, a wrong signature, issuer or audience, no `sub`, and `alg: none`. 500 with a plain message when the keys can't be fetched.
3. A person sent in the request body is ignored.
4. Each stamping rule above, for organization, contact, deal and activity, and stage changes.
5. Sample records have no person, and show one under `changed_by` once changed. The name falls back to the email.
6. A version 1 database upgrades with every row kept, no person, and a copy saved. A newer version is left alone, and the message has no password.
7. Settings: the environment wins over `.env`, empty means SQLite, a missing Supabase setting is named.
8. `seed` and `clear` with a Postgres URL (the database itself faked): the right word goes ahead, a wrong word or no terminal changes nothing, nothing is copied. Neither removes `users`.
9. The Postgres address gets the psycopg driver, and row level security is asked for on every table, checked from the compiled statements.
10. The built files are served, an unknown address gets `index.html`, an unknown `/api` address gets 404, and `../` reaches nothing.
11. Text with a NUL is refused. A huge id is a 404.

Phase 2:

12. Part of a name, any case, with and without accents, in both directions.
13. Every word must be in the name, in any order. Other fields don't match.
14. Sorted by name, 5 for each group, the right `more`, and the second detail.
15. No words, only spaces, `%` and `_`: no error, and no wildcard matching.

### Unit tests, frontend (Vitest)

Phase 1:

16. Signed out shows only the sign-in screen. Signing in shows the page at the address asked for.
17. A wrong password and an unreachable Supabase each say their line from `look.md`.
18. Requests carry the token. A 401 covers the page, and what was typed in a dialog and in the activity form is still there after signing in again. A different person gets a fresh app.
19. A record's page shows both names, one, or neither. Timeline entries show who.

Phase 2:

20. Results grouped, "more" counts, and the nothing-found line.
21. Arrows and Enter open the record and empty the box, Escape closes, a click opens.
22. Enter before the new results arrive opens nothing stale. A failed search says why.
23. With something typed in a form, choosing a result asks first.

Phase 3:

24. Initials: two words, one word, three words, an email with and without dots, accented letters.
25. Theme: System by default, an old `light` or `dark` kept, System follows a change of the device's setting, storage that throws is ignored.
26. The menu shows name and email, marks the chosen theme, signs out with local scope and drops loaded records.
27. Signing out with something typed asks first. "Keep editing" stays signed in.

Coverage stays at 80% or more on both sides. Every unit test runs in under a second.

### End-to-end tests (Playwright, Chrome, against the stand-in)

`auth.spec.ts`:

1. Signed out, every address shows the sign-in screen and `/api` refuses.
2. Signing in opens the address asked for, and stays after a reload and a new tab.
3. A wrong password is refused. With the stand-in stopped, the screen says sign-in can't be reached.
4. A sign-in ended while a form is open: cover, sign in again, what was typed is there and saves.
5. Add a contact, a deal and a call, then move the card: each shows the person. A second person's edit shows as the last change.

`build.spec.ts`:

6. Build into a temporary folder with stand-in settings, run `npm start`, sign in, refresh on a record's page.
7. The built files hold no `DATABASE_URL` value or other setting from `.env`.

`search.spec.ts`:

8. Finds an organization, a contact and a deal by part of a name in any case, from several pages, by keyboard and by mouse.
9. A table's own search still looks in its other columns.

`menu.spec.ts` and `theme.spec.ts`:

10. Each theme choice is remembered after a reload and after signing out. System follows the device, also while open.
11. A dark page is marked dark before the app loads. The sign-in screen follows the theme.
12. Sign out affects this browser only, and asks first when something is typed.

Existing specs:

13. All pass signed in. `screens.spec.ts` adds the sign-in screen, the open menu and the open search list, in both modes, for faint text and sideways scrolling.
14. `speed.spec.ts` times the top bar's search on 1,000 records, under 100 ms (PERF-1).
15. `commands.spec.ts` still finds SQLite copies, with no question asked.

### By hand, against Supabase

- `npm run dev` on an empty project loads the sample data once.
- Sign in. Add, edit, move, undo, mark done and delete one of each. Reload and restart.
- With the publishable key, Supabase's Data API reads and changes nothing, and sign-up is refused.
- `npm run seed` with a wrong word changes nothing.
- `npm run build`, then `npm start`, signed in (success criterion 6).
- On Render: sign in, refresh on a record's page, check the names.

### Success criteria

| Criterion | Proof |
|---|---|
| 1. `npm run check` passes without touching Supabase | Run it with and without `.env` |
| 2. Signed out refuses, signed in works | Unit 1, 2, 16. End-to-end 1, 13 |
| 3. Who added each record | Unit 4, 19. End-to-end 5 |
| 4. Search | Unit 12. End-to-end 8 |
| 5. Theme | Unit 25. End-to-end 10 |
| 6. Built app against Supabase | By hand |
