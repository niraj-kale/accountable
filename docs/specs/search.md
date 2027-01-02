# Search

- **FIND-1** A search box in the top bar finds organizations, contacts and deals by name, from any page.
- **FIND-2** It ignores case and accents, and every word typed must be found somewhere in the name. Part of a word is enough. SQLite and Postgres give the same results.
- **FIND-3** Results appear as you type, grouped under Organizations, Contacts and Deals, sorted by name. Each group shows up to 5, then how many more there are, as `3 more`. A second detail tells apart two with the same name: an organization's industry, or a contact's or deal's organization.
- **FIND-4** The arrow keys move through the results, Enter or a click opens the record, and Escape closes the list. Enter opens only the result the arrow keys are on, and does nothing while the listed results are still for earlier text. Opening a record empties the box. Leaving a page with something typed in a form still asks first (GEN-9).
- **FIND-5** When nothing matches, the list says `Nothing matches "harbor".`
- **FIND-6** The box doesn't change a table's own search (TAB-1), which also looks in other columns.
- While the first results load, the list says `Searching…`. If the search fails, the list says why. The box takes up to 200 characters.
- Accents are the marks Unicode can separate from a letter, so `ø` and `ł` don't match `o` and `l`. Table search is the same.
