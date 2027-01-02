# Everywhere and forms

## Everywhere

- **GEN-1** Five sections are always one click away: Dashboard, Organizations, Contacts, Deals and Pipeline. The app opens on the Dashboard. A top bar on every page holds the search box (FIND-1) and the user menu (AUTH-5).
- **GEN-2** Every page has its own address, so refresh, back, forward and bookmarks work. Going back to a table keeps its search, sorting, filter and page.
- **GEN-3** Every change is saved before the app says it's saved, and is still there after a refresh and a restart. If saving fails, the app says so in plain words, and what was typed is still there. Other people's changes appear when a page is opened or the window is used again.
- **GEN-4** Money is shown in US dollars, as in `$48,000`. Dates are shown as `Dec 31, 2026`. The sides of the charts use short forms, such as `$20K` and `Dec`.
- **GEN-5** Every screen looks finished with no records: it says what will appear there and offers the button that adds the first one.
- **GEN-6** Everything works with the keyboard, including moving cards. Each page starts with a "Skip to the page" link. Color is never the only way something is shown.
- **GEN-7** A message at the bottom of the screen says what a change did, for 5 seconds, or what went wrong, for 10. Several can show at once, and each lasts its own time. One with an Undo button lasts 10 seconds. Ctrl+Z or Cmd+Z undoes the latest of those, but not while a field, form or dialog is in use.
- **GEN-8** The second half of a double click, or of Enter or Space pressed twice within half a second, does nothing if what's there now isn't what was pressed first. So it can't act on whatever moved into place. A click that only closed a calendar doesn't count as a first press, and separate clicks always count.
- **GEN-9** The app asks before losing what was typed: on closing a form, following a link, using the browser's Back button, signing out, or closing or refreshing the tab. In a dialog, any change counts, a half-typed date included. In the form for logging an activity, only a typed description or next step counts.
- **GEN-10** A page that can't load says why and offers "Try again". An address with nothing there says "Page not found", and a record that has gone says it no longer exists.
- **GEN-11** "Today" comes from the clock of the computer running the backend, so on Render it's the date in UTC, for everyone. An app left open picks up a new day within a minute, or when its window is used again, and loads everything afresh.
- **GEN-12** The theme is Light, Dark or System, chosen in the user menu. System is the default and follows the device's setting, including a change while the app is open. The browser remembers the choice, so it's still there after a reload and after signing out, and a page in dark mode doesn't show light first. A light or dark choice saved before there was System is kept. Each browser keeps its own, each address counts separately, and `npm run seed` and `npm run clear` leave it alone. The sign-in screen, charts, dialogs and messages follow the theme. A choice made in another tab applies on reload, or when the device's setting changes. If the browser refuses storage, a choice lasts until a reload.

## Forms

- **FORM-1** Adding and editing open in a dialog over the page. The first field is ready to type in, and Enter saves, once however often it's pressed. In notes, Enter starts a new line and Ctrl or Cmd with Enter saves. A problem is shown beside its field.
- **FORM-2** Names can be up to 200 characters, notes and activity descriptions 5,000, and other text 300. Spaces at either end are removed, and text that is only spaces counts as empty.
- **FORM-3** A value is whole US dollars from 0 to 999,999,999, typed as `48000`, `48,000` or `$48,000`. Cents are refused. A probability is a whole number from 0 to 100.
- **FORM-4** A date is typed a part at a time or picked from a calendar, and is from 2000 to 2100. An unfinished date, or a day that doesn't exist, is refused. Leaving the box moves such a day to the last one of its month, and the next save says there's no such date, once, so a day nobody has seen is never saved. A button to clear it appears as soon as any part is typed.
- **FORM-5** A website gets `https://` added if it has no scheme. Only `http` and `https` addresses that look like a website are accepted.
- **FORM-6** Two records can have the same name. The app doesn't look for duplicates.
