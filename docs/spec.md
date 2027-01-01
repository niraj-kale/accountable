# Spec: Accountable

This document, with the area files in `docs/specs/`, describes the whole product as it stands today: what it's for, what it does, how it works and how it looks. A change to the product updates this document too. The stack is in `docs/TECH_STACK.md` and the look follows the brand skill, `.claude/skills/brand/SKILL.md`.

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

## Index

Each area file in `docs/specs/` is part of this spec: where one says "this document", it means the spec.

| File | What's in it | IDs |
|---|---|---|
| [everywhere.md](specs/everywhere.md) | Rules for every page, and forms | GEN, FORM |
| [records.md](specs/records.md) | Organizations, contacts and deals: tables, record pages, deleting | TAB, REC |
| [deals.md](specs/deals.md) | Deal stages, probability, close dates, winning and losing | DEAL |
| [pipeline.md](specs/pipeline.md) | The pipeline board and its cards | PIPE |
| [activities.md](specs/activities.md) | Notes, calls, emails, timelines and follow-ups | ACT |
| [dashboard.md](specs/dashboard.md) | Figures, panels, charts and their definitions | DASH |
| [data.md](specs/data.md) | Commands, sample data, backups and setup | DATA |
| [speed.md](specs/speed.md) | Speed limits | PERF |
| [architecture.md](specs/architecture.md) | Parts, main choices, code rules, libraries, database, API, testing | |
| [look.md](specs/look.md) | Layout, color, type, movement and words | |

## Things to know

1. **Nothing backs up your records day to day.** Copies are saved only when you run `npm run seed` or `npm run clear`. The database is in the project folder, unencrypted, so deleting the folder deletes the records and the copies. Include `data/` in your computer's own backups before you rely on it.
2. **The drag-and-drop library is stable but quiet.** `@hello-pangea/dnd` suits this board best, but its last release was in February 2025. It's used in one file, so it can be replaced.
3. **The pipeline draws only the cards in view,** to stay quick with 1,000 deals. The browser's own Find can't see the rest. The search box on the Deals table can.
4. **The sample data gets old.** Its dates are set from the day it's loaded, so after a few weeks most follow-ups are overdue. `npm run seed` refreshes it, and replaces everything else too.
5. **It has been tested only on a Mac with Chrome.** The commands are written to work on Linux and Windows too.

## Not in the product

Sign-in, user accounts or several users, and a record of who did what. Running anywhere but this computer. Phone layouts. Following the device's own dark mode setting. AI features. Email, calendar or phone integrations. Currencies other than US dollars. Reports beyond the dashboard. Tags or custom fields. Changing the pipeline stages. Importing or exporting data. A restore command (the steps for putting a copy back are in `docs/STATUS.md`). Finding duplicates, and deleting several records at once.
