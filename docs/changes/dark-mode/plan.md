# Plan: dark mode

Builds GEN-12 and the dark mode column of the color table in `docs/spec.md`, to meet `intent.md`. No new dependencies, and no backend change.

The approach: dark mode is a second set of values for the color tokens in `theme.css`, switched by `data-theme="dark"` on `<html>`. Screens keep using token classes. No screen gets a `dark:` class.

## Files that change

### New

| File | What it holds |
|---|---|
| `frontend/src/lib/theme.ts` | `type Mode = 'light' \| 'dark'`, `savedMode(): Mode` and `switchTo(mode: Mode): void`. The choice is saved in `localStorage` under `accountable-theme`. Anything but `dark` reads as light. Dark sets `data-theme` and `color-scheme` on `<html>`, and light removes both. Storage that throws is ignored |
| `frontend/src/lib/theme.test.ts` | Unit tests for the above |
| `frontend/src/components/ThemeToggle.tsx` | One button, outside the `<nav>`, pushed to the bottom of the left column. It reads "Dark mode" with a moon in light mode, and "Light mode" with a sun in dark mode. Same size and look as a section link |
| `e2e/theme.spec.ts` | End-to-end tests of the toggle |
| `docs/changes/dark-mode/*.png` | Dashboard and pipeline, in both modes |

### Changed: colors in `frontend/src/theme.css`

Dark values go in one `:root[data-theme='dark']` rule inside `@layer base`.

Existing tokens that get a dark value:

| Token | Light | Dark |
|---|---|---|
| `page` | `#f0f4f5` | `#04232e` |
| `panel` | `#ffffff` | `#000000` |
| `well` | `#e3eaec` | `#0d3644` |
| `ink` | `#073b4c` | `#cdd8db` |
| `quiet` | `#4a6b78` | `#94aeb7` |
| `mist` (Lost, and quiet button hover) | `#cdd8db` | `#3e5c68` |
| `green-pale` | `#c6f4e8` | `#024b38` |
| `marigold-pale` | `#ffebc2` | `#594418` |
| `coral-pale` | `#fdddd3` | `#563125` |
| `cerulean-pale` | `#c3e1eb` | `#06303e` |

New tokens. Each exists because one of today's tokens does two jobs, which would break when its value changes:

| Token | Light | Dark | For |
|---|---|---|---|
| `midnight` | `#073b4c` | same | Logo square, and text on green, marigold and coral |
| `white` | `#ffffff` | same | Text on deep cerulean and deep raspberry |
| `on-ink` | `#ffffff` | `#073b4c` | Text on an `ink` fill |
| `link` | `#0e7497` | `#4fc3e8` | Links |
| `alert` | `#c2224c` | `#ff7a96` | Raspberry text |
| `float` | `#ffffff` | `#0d3644` | Calendar and pick list |
| `float-hover` | `#e3eaec` | `#133f4e` | Hover and focus inside those |

`field`, `green`, `green-strong`, `marigold`, `coral`, `cerulean`, `cerulean-deep`, `raspberry`, `raspberry-deep`, `raspberry-strong`, `shade` and the shadows don't change.

### Changed: classes (all under `frontend/src/`)

| File | Change |
|---|---|
| `components/labels.tsx` | New, Lead, Qualified and Proposal get `text-midnight`. Lost gets `text-ink`. Negotiation, Overdue and Late use `text-white`. Won and Customer use `text-on-ink` |
| `components/Button.tsx` | `main` gets `text-midnight`, `danger` uses `text-white` |
| `components/messages.tsx` | A message uses `text-on-ink`, a problem `text-white`, and focus outlines match. Undo uses `text-midnight` |
| `components/Shell.tsx` | Adds `ThemeToggle`. Skip link uses `text-on-ink`, logo uses `bg-midnight` |
| `components/fields.tsx` | Focused date part and chosen day use `text-on-ink`. Calendar uses `bg-float` and `bg-float-hover`. Problem text uses `text-alert` |
| `components/RecordPicker.tsx` | List uses `bg-float`, focused option `bg-float-hover` |
| `components/DataTable.tsx` | Chosen filter uses `text-on-ink`, delete hover `text-alert` |
| `components/useSavingForm.tsx` | `text-white` |
| `components/RecordPage.tsx` | `hover:text-white` |
| `features/activities/ActivityForm.tsx` | Chosen type and quick date use `text-on-ink` |
| `features/dashboard/chart.tsx` | Tooltip uses `text-on-ink` |
| `components/ConfirmDelete.tsx`, `features/activities/Timeline.tsx`, `features/dashboard/FollowUps.tsx`, `features/pipeline/DealCard.tsx` | `text-raspberry-deep` becomes `text-alert` |
| `components/Details.tsx`, `components/NotFound.tsx`, `features/contacts/ContactPage.tsx`, `features/organizations/OrganizationPage.tsx`, `features/dashboard/FollowUps.tsx` | `text-cerulean-deep` becomes `text-link` |

The charts need no change: they read `var(--color-…)`.

### Changed: other

| File | Change |
|---|---|
| `frontend/index.html` | A small script in `<head>` that applies a saved dark choice before the first paint. It sets `color-scheme`, so no color code is needed here. It ignores storage that throws |
| `frontend/src/test-setup.ts` | After each test, clears `localStorage` and the attributes on `<html>` |
| `frontend/src/components/Shell.test.tsx` | Toggle tests |
| `e2e/screens.spec.ts` | Organization 3 added, and a dark mode pass |
| `docs/STATUS.md` | Dark mode moves from "not built" to what works |

## Order of work

Each phase ends with `npm run check` passing and one commit. Within a phase, write the tests first and see them fail.

### Phase 0: fix the faint labels, then record light mode

First the fix, which is its own commit:

1. Add `/organizations/3` to the pages in `screens.spec.ts`. It has linked Qualified and Lost deals, so it must fail on faint text.
2. Add the `midnight` token. In `labels.tsx`, give New, Lead, Qualified and Proposal `text-midnight`, and Lost `text-ink`. The test passes.

Then record light mode, before any other product code changes:

1. Write a temporary `e2e/light-baseline.spec.ts` that uses `toHaveScreenshot` on every page (`/`, the three tables, one record of each, `/pipeline`, an unknown address), on organization 3, and on these states: a form with a mistake, an open calendar, an open pick list, a delete question, a message with Undo and a chart tooltip.
2. Record the pictures with `--update-snapshots`.
3. Never commit the spec or its pictures. Move them out of the repo before each commit and back for each comparison.

### Phase 1: split the tokens, light only

1. Add the other new tokens to `theme.css` with their light values.
2. Make the rest of the class changes in the tables above, except the toggle.
3. Run the baseline comparison. It must show no differing pixels.

### Phase 2: the toggle and remembering

1. Write `theme.test.ts`, the new `Shell.test.tsx` tests and end-to-end tests 2 to 6 in `e2e/theme.spec.ts`.
2. Add `theme.ts`, `ThemeToggle.tsx`, the script in `index.html` and the cleanup in `test-setup.ts`.
3. The toggle now switches and is remembered, but colors don't change yet.

### Phase 3: the dark colors

1. Write end-to-end test 1 and the dark pass in `screens.spec.ts`.
2. Add the dark rule to `theme.css`.
3. Fix whatever the tests report, by changing tokens or token classes only.

### Phase 4: check and close

1. Run the baseline comparison again, hiding the toggle from the spec, then delete the spec and its pictures.
2. Use the app in Chrome in both modes and look at every screen, dialog and message.
3. Copy `dashboard-1280.png`, `pipeline-1280.png`, `dashboard-dark-1280.png` and `pipeline-dark-1280.png` from `test-results/screens/` to `docs/changes/dark-mode/`.
4. Update `docs/STATUS.md` and run `npm run check`.

Review and merge then follow `docs/REVIEW.md` and `docs/IMPROVE.md`.

## Risks

| Risk | What guards against it |
|---|---|
| A color use is missed and something is unreadable in dark mode | The contrast check on every page and state, then a look by eye |
| The contrast check (`e2e/contrast.ts`) reads only text and hints, not shapes, icons, edges, typed values or hover colors | Color assertions in `screens.spec.ts`, and a look by eye |
| Splitting tokens changes light mode | The baseline comparison in phases 1 and 4 |
| Dark edges are weak: a black dialog on the dimmed page is about 1.4 to 1, and shadows don't show | Judge from the screenshots. A change here means changing the spec first |
| Lists for stage, status and similar are drawn by Chrome, so they are Chrome's dark gray, not `#0d3644` | Accepted |
| A delete icon under the pointer is about 2.9 to 1 on the dark hover color. It is an icon, so the text rule doesn't cover it | Judge by eye |
| Vite adds the styles with JavaScript, so a reload briefly shows Chrome's own dark background before `#04232e` | Dark to dark. A test checks that the page is marked dark before the app loads |
| The storage key and the apply logic are written twice, in `index.html` and `theme.ts` | The reload tests fail if they differ |
| Node 26 has its own `localStorage`, which could hide the one the unit tests expect | Confirm in phase 2 |
| Other open tabs keep their mode until reloaded | Accepted |
| The pale chart tints and `float-hover` are not in the spec | Picked here. Check them on the screenshots |

## Proof

### Unit tests (Vitest)

`frontend/src/lib/theme.test.ts`

1. Light until dark has been chosen.
2. Light when the saved value is neither mode.
3. Switching to dark marks the page and saves the choice.
4. Switching back to light removes the mark and saves light.
5. It still switches, without an error, when storage throws.

`frontend/src/components/Shell.test.tsx`

6. The button reads "Dark mode", and "Light mode" once pressed. It is there after moving to another section, and on a page that can't load.
7. With dark saved, it starts as "Light mode".

Coverage stays at 80% or more.

### End-to-end tests (Playwright, Chrome)

`e2e/theme.spec.ts`

1. Every page, including an unknown address, has the toggle. It switches the page background to `#04232e` and back to `#f0f4f5`.
2. The choice is remembered after a reload, dark and then light (success criterion 2).
3. The app is light on first visit when the device is set to dark.
4. With `main.tsx` held back after a reload, `<html>` is already marked dark.
5. The toggle works with Enter and with Space.
6. Switching keeps what was typed in the activity form.

`e2e/screens.spec.ts`, in light mode

7. Organization 3 has no faint text, so the labels on linked deals are readable.

`e2e/screens.spec.ts`, in dark mode

8. Every page, with sample records and with none: no faint text and no sideways scrolling. Pictures are saved with `-dark` in the name.
9. No faint text on: organization 3, a form with a mistake, an open calendar, an open pick list with an option focused, a delete question, a message with Undo, a problem message, a chart tooltip, a chosen filter, a chosen activity type and quick date.
10. Stage colors match the spec on the table labels, column squares, funnel and won charts: Won is `#cdd8db` with Midnight text, Lost `#3e5c68` with Sea Mist text, and the others keep their color with Midnight or white text.

The existing light mode tests pass unchanged.

### Checks run once

- The baseline comparison: light mode is pixel for pixel as it was after the label fix, apart from the toggle.
- The four screenshots in `docs/changes/dark-mode/` (success criterion 3).
- A look through both modes in Chrome.
- `npm run check` passes (success criterion 1).
