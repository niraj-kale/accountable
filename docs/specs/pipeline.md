# Pipeline

- **PIPE-1** One column per stage, in order. Each card shows the deal's name, organization, value, probability and close date, and says when there's no organization, value or date.
- **PIPE-2** A card can be dropped anywhere in any column, and stays there after a refresh.
- **PIPE-3** The board shows the value and expected revenue of open deals. Each column shows its own value, expected revenue and number of deals. All of them change the moment a card is dropped.
- **PIPE-4** If a move can't be saved, the card and the totals go back and the app says why.
- **PIPE-5** Each column has an Add button that opens the deal form at that stage, and the page's "Add deal" button opens it at New. A new deal goes to the top of its column, and so does a deal whose stage was changed somewhere else.
- **PIPE-6** All six columns fit side by side on a screen 1280 pixels wide. Each column scrolls on its own.
- **PIPE-7** After a card is dropped into Won or Lost from another column, the message that appears has an Undo button for 10 seconds. Undo puts back the deal's stage, place, close date and probability and its main contact's status, and removes the timeline entry. If any of these has been changed again since the drop, nothing is undone and the app says why. One exception: a contact who has won another deal since the drop stays a customer, and the rest is undone. If that win is undone too, their status goes back to what it was before the first.
- **PIPE-8** A click or Enter opens a card's deal. Space picks a card up, the arrow keys move it, Space drops it and Escape puts it back. Each step is announced to screen readers.
- **PIPE-9** The board holds still while a card is being dragged. Moves are saved one at a time, in order. If the card to drop before has left that column in the meantime, nothing moves and the app says so, whoever moved it.

## How it looks

- Pipeline cards are small and all the same height, with three lines: name, then organization and probability, then value and close date.
- When a name or value doesn't fit on a card, it's cut short, and the full text shows on hover.
- Cards with a late deal have a Raspberry "Late" label with an icon.

## Screen

Pipeline:

```
[nav]  Pipeline                    Open pipeline $525,300   Expected revenue $228,565   [ Add deal ]

       New  8        +  Qualified  6  +  Proposal  5   +  Negotiation  5  +  Won  20   +  Lost  12  +
       $136,800         $106,000         $129,000         $153,500           $415,500     $233,000
       $13,680 expected $31,900 expected $64,500 expected $118,485 expected  ...          ...
       [ card ]         [ card   Late ]  [ card ]         [ card ]           [ card ]     [ card ]
```
