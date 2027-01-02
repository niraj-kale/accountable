# Design: how it looks

## The Day sheet

The look follows `docs/mockups/mockup-2-day-sheet.html`, with its two screenshots beside it. It was chosen because it shows the most information at once: follow-ups, the main figures and the charts sit side by side, and a pipeline column fits about 8 cards on a laptop screen. It has a light and a dark mode (GEN-12), for a laptop or desktop screen. The mockup shows light mode, and has no top bar.

- Narrow navigation on the left, with an icon and a label for each section. The logo keeps its Midnight square in both modes.
- A top bar above each page, with the search box and, at the right, a round button with the person's initials. It has no line under it, and it scrolls away with the page. The theme choice is in its menu, under "Theme", as Light, Dark and System, with the chosen one marked by a check.
- Color stays quiet. On the dashboard and pipeline, stage colors appear only in the charts and as a small square beside each column's name. Tables and record pages use small colored labels for stage and status.

Where the mockup and this document differ, this document wins. The mockup's records are invented, and its buttons and dragging don't work. The other two mockups, Flow and Blocks, were not chosen.

## Color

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
| Messages, chart tooltips, the initials button, and the chosen filter, type, date or theme | Midnight, white text | Sea Mist, Midnight text |
| Calendars and pick lists | White | `#0D3644`, to stand out from a black panel or dialog |

In the user menu and the search list, the highlighted row has a 2px outline inside it: in the text color, or in the chosen row's text color on the chosen theme.

In each mode, a stage has the same color on every screen. Cerulean and Raspberry are darkened behind small text and on buttons, because white on the exact colors has a contrast of 4.0 and 3.6. In both modes, all the small-text pairs above reach at least 4.5. Charts, icons and large areas use the exact colors.

## Type

- **Instrument Sans** for headings, labels and body text.
- **JetBrains Mono** for money, percentages, dates and counts, lined up on the right in tables.
- **Instrument Serif** in one place: the sentence at the top of the dashboard.

## Movement

- Movement is brief and only where it helps: a card lifting and settling, and a dialog opening. It's turned off for people whose computer asks for reduced motion.

## Words

Plain and short, with no exclamation marks. Buttons say what they do: "Add contact", "Log call", "Delete deal".

| Moment | Words |
|---|---|
| A deal is won | Harbor Foods renewal won. Maria Lopez is now a customer. [Undo] |
| No contacts yet | No contacts yet. Add the people you deal with, starting with your next call. |
| Nothing found | No deals match "harbor". |
| Saving failed | This change wasn't saved. Check that you're online, then try again. |
| Loading failed, with no reply | Accountable isn't answering. Check that you're online, then try again. |
| Leaving with text typed | Leave without saving? What you typed will be lost. |
| Wrong email or password | That email or password isn't right. |
| Sign-in can't be reached | Sign-in can't be reached. Check that you're online, then try again. |
| Search box, empty | Search organizations, contacts and deals |
| Search results loading | Searching… |
