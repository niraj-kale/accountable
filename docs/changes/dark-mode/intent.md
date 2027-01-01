# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle and the label fix under Decisions.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Decisions

- The choice is remembered in the browser, with no backend or database change. Each browser remembers its own, `localhost` and `127.0.0.1` count separately, and `npm run seed` and `npm run clear` leave it alone.
- In dark mode, Won and Customer are Sea Mist (`#CDD8DB`) instead of Midnight, including the charts of won deals. Lost becomes a darker grey-blue so the two stay distinct.
- This change also fixes the stage labels on linked deals, on organization and contact pages. Today they take the quiet text color in light mode and fall short of the contrast that spec.md asks for. They get the text color spec.md gives them.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
