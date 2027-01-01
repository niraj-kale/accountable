# Spec: Accountable

This document, with the area files in `docs/specs/`, describes the whole product as it stands today: what it's for, what it does, how it works and how it looks. A change to the product updates this document too. The stack is in `docs/TECH_STACK.md` and the look follows the brand skill, `.claude/skills/brand/SKILL.md`.

## The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM that a small team shares on the web. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

It's for a small sales team. Everyone signs in and works on the same organizations, contacts and deals, and each record shows who added it. Supabase handles sign-in and holds the data, and the app connects to no other system.

Four things must always be excellent: a stunning dashboard, a smooth pipeline board, data that can be trusted and fast daily entry.

There are four kinds of record:

- **Organization:** a company we do business with. Name, website, industry and notes. It has many contacts and many deals.
- **Contact:** a person we deal with. Name, email, phone, job title, organization and status (Lead, Qualified or Customer). A lead is a contact with the Lead status, so there's no separate list of leads.
- **Deal:** a potential sale. Name, organization, main contact, stage (New, Qualified, Proposal, Negotiation, Won or Lost), value in US dollars, probability of close, and expected or actual close date.
- **Activity:** a note, call or email on a contact or a deal, with a description, the date it happened, and optionally a follow-up.

## Index

Each area file in `docs/specs/` is part of this spec: where one says "this document", it means the spec.

| File | What's in it | IDs |
|---|---|---|
| [everywhere.md](specs/everywhere.md) | Rules for every page, the theme, and forms | GEN, FORM |
| [accounts.md](specs/accounts.md) | Signing in and out, the user menu, who added and changed what | AUTH |
| [search.md](specs/search.md) | The search box in the top bar | FIND |
| [records.md](specs/records.md) | Organizations, contacts and deals: tables, record pages, deleting | TAB, REC |
| [deals.md](specs/deals.md) | Deal stages, probability, close dates, winning and losing | DEAL |
| [pipeline.md](specs/pipeline.md) | The pipeline board and its cards | PIPE |
| [activities.md](specs/activities.md) | Notes, calls, emails, timelines and follow-ups | ACT |
| [dashboard.md](specs/dashboard.md) | Figures, panels, charts and their definitions | DASH |
| [data.md](specs/data.md) | Settings, commands, sample data, backups and hosting | DATA |
| [speed.md](specs/speed.md) | Speed limits | PERF |
| [architecture.md](specs/architecture.md) | Parts, main choices, code rules, libraries, database, API, testing | |
| [look.md](specs/look.md) | Layout, color, type, movement and words | |

## Things to know

1. **Accountable can't restore the team's records.** `npm run seed` and `npm run clear` replace or delete everything on Supabase, after a typed confirmation, and save no copy. Supabase's free plan makes no automatic backups either. A local SQLite file is still copied first (DATA-3).
2. **Anyone who can sign in can do anything,** including editing and deleting what others added. When two people change the same field, the last save wins.
3. **The free plans go to sleep.** Render stops the app after 15 minutes without visitors, and the next visit takes about a minute. Supabase pauses a project after a week of low use, until someone restores it in its dashboard.
4. **Strangers are kept out partly by a setting in Supabase that the app can't set:** sign-up must be turned off there (AUTH-1).
5. **The drag-and-drop library is stable but quiet.** `@hello-pangea/dnd` suits this board best, but its last release was in February 2025. It's used in one file, so it can be replaced.
6. **The pipeline draws only the cards in view,** to stay quick with 1,000 deals. The browser's own Find can't see the rest. The search box on the Deals table and the one in the top bar can.
7. **The sample data gets old.** Its dates are set from the day it's loaded, so after a few weeks most follow-ups are overdue. `npm run seed` refreshes it, and replaces everything else too, for the whole team.
8. **It has been tested only on a Mac with Chrome.** The commands are written to work on Linux and Windows too. The automated tests use SQLite, so Postgres is checked by hand.

## Not in the product

Roles and permissions. A sign-up page. Signing in with Google or magic links, and resetting a password. Moving the records in a local SQLite file to Supabase. Phone layouts. AI features. Email, calendar or phone integrations. Currencies other than US dollars. Reports beyond the dashboard. Tags or custom fields. Changing the pipeline stages. Importing or exporting data. A restore command (the steps for putting a copy of a SQLite file back are in `docs/STATUS.md`). Finding duplicates, and deleting several records at once.
