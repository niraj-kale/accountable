# Records and tables

## Tables: Organizations, Contacts and Deals

- **TAB-1** Each table has a search box that filters as you type, headings that sort when clicked, 50 rows to a page, an Add button, and Edit and Delete on every row. Clicking a row opens the record.

| Table | Columns | Search looks in |
|---|---|---|
| Organizations | Name, industry, website, contacts, deals, open pipeline value | Name, industry, website |
| Contacts | Name, status, organization, job title, email, phone, last activity | Name, organization, job title, email, phone |
| Deals | Name, organization, main contact, stage, value, probability, close date | Name, organization, main contact, stage |

  Last activity is the date of the latest note, call or email on the contact, or on a deal where they're the main contact. Stage changes don't count.

  Search ignores case and accents, and every word typed must be found somewhere in those columns. Tables start sorted by name. Blank cells sort last both ways, stages sort in pipeline order, and statuses sort as Lead, Qualified, Customer. Under the table is the range shown, such as "1 to 50 of 60". When nothing matches, the table says so and offers to show everything.

- **TAB-2** Contacts can be filtered by status: All, Lead, Qualified or Customer, each with its count. A contact added while a filter is on starts with that status. Otherwise it starts as a lead.
- **TAB-3** Deleting asks first and says exactly what will happen, with counts. For example: "Delete Maria Lopez? 2 linked deals will stay, without a main contact. 5 timeline entries will be deleted, including 1 open follow-up." If nothing else is affected, it says "Nothing else will change."

## Records

- **REC-1** Required fields: a name for an organization or contact, a name and stage for a deal. Everything else is optional, so a deal can have no organization or main contact.
- **REC-2** An organization's page shows its details, open pipeline value, contacts and deals, and can add a contact or deal already linked to it. Its website opens in a new tab. It shows who added and last changed it (AUTH-6).
- **REC-3** A contact's page shows their details, organization, deals and timeline, has the form for logging an activity, and can add a deal with them as main contact. Their email and phone open the computer's own apps. It shows who added and last changed them (AUTH-6).
- **REC-4** A deal's page shows its details, organization, main contact and timeline, has the form for logging an activity, and has a button for each stage to change it directly. It shows who added and last changed it (AUTH-6).
- **REC-5** Records can be edited and deleted from their own page as well as from the table.
- **REC-6** An organization or contact is chosen in a form by typing part of its name. A second detail tells apart two with the same name. Typing a whole name and moving on chooses it, if only one has it. A new name can be added there, and is created when the form is saved, so cancelling leaves nothing behind. A contact added this way is a lead in the deal's organization. Choosing a main contact fills in an empty organization with theirs.
- **REC-7** Deleting an organization unlinks its contacts and deals. Deleting a contact unlinks their deals, so past revenue still counts, and deletes the contact's own activities. Deleting a deal deletes its activities and stage changes.

## Screens

Contact page (a deal's page is the same shape, with its stage buttons on top):

```
Maria Lopez  (Customer)                                     [ Edit ] [ Delete ]

[ Details             ]   [ Log:  Call | Note | Email                         ]
[ Organization        ]   [ What happened?                                    ]
[ Deals               ]   [ Follow up: Tomorrow | In 3 days | Next week | Pick ]
[ Added by, changed by]   [ Next step (optional)                        ]

                          Timeline
                          Dec 30  Call   Agreed the new price                Sam Reed
                          Dec 28  Stage  Moved from Proposal to Negotiation  Jo Park
                                         Harbor Foods renewal
```
