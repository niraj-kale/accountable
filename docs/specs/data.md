# Data and commands

- **DATA-1** `npm run dev` starts the app. The first time, it loads the sample data. After that, it never adds or removes records.
- **DATA-2** `npm run seed` replaces everything with fresh sample data. `npm run clear` removes everything, and the app stays empty after a restart. Neither asks for confirmation.
- **DATA-3** Both save a dated copy first, such as `data/backups/accountable-2026-12-31-162045.db`, and print where it is. A copy never replaces another. If the copy fails, they stop and change nothing. If they fail partway, the old records are still there. If there's no database yet, they say there was nothing to copy. A database that can't be read, or was made by a different version, is left alone, and the command or the app stops and says where it is.
- **DATA-4** The sample data has about 25 organizations across at least 6 industries, 60 contacts and 50 deals. It covers every status and stage, wins in each of the last 12 months, losses, closings in the months ahead, 3 or more late deals, and both overdue and upcoming follow-ups. Every record is invented, and the same day always gives the same records.
- **DATA-5** The app can only be reached from the computer it runs on, by the names `127.0.0.1` and `localhost`, and it sends nothing to the internet.
- **DATA-6** `npm run setup` installs everything, once, with an internet connection. After that nothing needs the internet.
