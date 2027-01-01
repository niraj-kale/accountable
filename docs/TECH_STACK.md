This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. Supabase provides sign-in, and the database is its Postgres, or a local SQLite file when `DATABASE_URL` is empty. The backend uses SQLAlchemy Core with no raw SQL, except one statement that turns row level security on in Postgres, and fills a new database with the sample data. Alembic's operations add columns to an older database.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

The app is deployed to Render, described by `render.yaml`, and also runs locally.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run setup` installs everything. Run it once, with an internet connection, after installing Node.js and uv
- `npm run setup` also installs a git pre-commit hook, run by [lefthook](https://lefthook.dev) from `lefthook.yml`
- `npm run dev` starts the backend and the frontend together
- `npm test` runs all the tests and fails if any test fails, or if unit test coverage is under 80%
- `npm run check` runs Prettier, ESLint, ruff, tsc, ty, gitleaks and `npm test`, and fails if any of them fails
- `npm run check:quick` is the same without the end-to-end tests
- `npm run format` fixes the formatting
- `npm run seed` resets the database to the sample data
- `npm run clear` empties the database, and it stays empty after a restart

On a SQLite file, `npm run seed` and `npm run clear` first save a dated copy in `data/backups/`. On Supabase they ask for a typed confirmation and save no copy.

- `npm run build` then `npm start` runs the built app, as Render does
- `npm run dev:test` runs the app against a stand-in for Supabase sign-in, with its own SQLite database

The checks also need [gitleaks](https://github.com/gitleaks/gitleaks), which `npm run setup` doesn't install.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.

GitHub Actions runs `npm run check:quick` on every push to any branch, from `.github/workflows/ci.yml`. It leaves out the end-to-end tests.
