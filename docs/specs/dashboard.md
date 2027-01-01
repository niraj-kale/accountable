# Dashboard

- **DASH-1** The dashboard shows the figures and panels below. Every deal, contact and follow-up on it links to its page. It covers the whole team's records, the same for everyone.
- **DASH-2** Its figures always match the records. Returning to it after any change shows the new figures.

| Figure or panel | Definition |
|---|---|
| Revenue won this month | Total value of Won deals with a close date this month, with last month's total beside it |
| Open pipeline | Total value of open deals, with how many there are and how many are late |
| Expected revenue | Each open deal's value times its probability, added up |
| Win rate | Won deals divided by won and lost deals, over the last 12 months, with both counts. "None yet" if nothing closed |
| Revenue won by month | Line chart, last 12 months |
| Deals won by month | Bar chart, last 12 months |
| Open pipeline by stage | Value, expected revenue and number of deals in each open stage |
| Sales funnel | Value that reached each stage, from New to Won, and the share that carried on from the stage before |
| Follow-ups | All that aren't done, overdue first and then by date. Each shows its next step, or the activity's description if it has none. Shows 8, with a button to show the rest |
| Recent activity | The latest 10 activities and stage changes, each with who made it |

- "Last 12 months" means this month and the 11 before it. Months with nothing in them show zero.
- The funnel covers open deals, plus deals won or lost in the last 12 months. An open or Won deal counts in its current stage and every stage before it. A Lost deal counts up to the stage it was in just before it was lost, or only in New if it was added as Lost, so the funnel shows where value drops out. If that stage was Won, it counts up to Negotiation, because Won is only for deals that are still won.
- A deal with no value counts as $0.
- Expected revenue is added up exactly and rounded once, at the end, with halves rounded up. The dashboard and the board use the same rule, so they always agree. Percentages also round halves up.
- **DASH-3** The top of the dashboard has today's date and a sentence about what needs attention, such as "3 follow-ups are overdue and 2 deals are running late."
- **DASH-4** Follow-ups are grouped under Overdue, Today, This week, Next week and Later, each with its count. Weeks run Monday to Sunday. A group with nothing in it is left out. An overdue one says how many days late it is.
- **DASH-5** With no organizations, contacts or deals, the dashboard says "A clean slate." and offers "Add contact".

## How it looks

- The dashboard opens with the sentence in large type. Follow-ups are on the left at reading size, with recent activity below them. The figures and charts are on the right.

## Charts

- Charts of won deals use the Won color: Midnight, or Sea Mist in dark mode. A Sea Green line would be too faint on white, with a contrast of 1.9. The revenue line has a light fill, and marks this month with a dot and its total.
- Sea Green, Marigold and Coral are pale against white, and Marigold and Coral look alike. So every stage in a chart has its name and value written beside it, with a gap between neighbors.
- In each open stage's bar, the part that's expected is in the stronger color. In dark mode the rest of the bar is a dim shade of that color, so the expected part still stands out.
- Hovering over a month, or reaching it with the arrow keys, shows exact figures. Grid lines are faint, and no chart has two vertical scales.
- Each chart's figures can also be read by a screen reader.

## Screen

Dashboard:

```
[nav]  Thursday, Dec 31, 2026
       4 follow-ups are overdue and 3 deals are running late.

       [ Follow-ups             ] [ Revenue won this month | Revenue won by month  ]
       [   Overdue              ] [ Open pipeline          | (line)                ]
       [   Today                ] [ Expected revenue       |                       ]
       [   Next week            ] [ Win rate               |                       ]
       [   Show all 11          ] [ Deals won by month     ] [ Open pipeline       ]
       [ Recent activity        ] [ (bars)                 ] [ by stage            ]
       [                        ] [ Sales funnel                                   ]
```
