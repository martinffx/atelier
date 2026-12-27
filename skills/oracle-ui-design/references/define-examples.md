# Define examples

Each fenced block is a complete project DESIGN.md for a fictional, single-screen brief.

## Website · Cinema programme

```markdown
# Cinema programme

## Identity

Use the cinema’s weekly printed programme as the reference. Pair every title with its times so readers can compare tonight’s screenings at a glance.

## Tokens

| Name | Value | Use |
| --- | --- | --- |
| date / small-date | Newsreader 600, 48/52px or 36/40px | Day heading on wide or narrow screens |
| title | Newsreader 600, 28/32px | Film names |
| time / detail | Source Sans 3 400, 18/24px or 16/24px | Tabular times or supporting text |
| ink / paper | #191919 / #FFFFFF | Text and rules on the page |
| accent | #A42119 | Active date underline and booking button with paper text |
| gap / inset / gutter / section | 4 / 16 / 24 / 48px | Focus gap, row padding, page margin, space between days |
| radius / elevation | 0px / none | Square, flat buttons and listings |
| rule / focus | 1px / 3px | Ink day divider and ink keyboard outline with a gap |
| measure / times / target | 960 / 240 / 44px | Maximum page width, time column width, minimum booking target height |

## Composition

Centre the programme within the gutter. Right-align times and let titles fill the remaining width. Below 720px use inset margins, small-date and left-aligned times below each title. Allow “The Personal History of David Copperfield” to wrap in full.

## States

Hold the date in place while loading. Show “No screenings on Tuesday” in the title column for an empty day. Keep sold-out times in ink with a “Sold out” label. On failure, put “Couldn’t load Tuesday’s times” and an underlined Retry link in the same row.

## Anti-patterns

A separate box around every film breaks the reading rhythm. Use row padding within a day and reserve rules for date changes.
```

## Product · Dispatch ledger

```markdown
# Dispatch ledger

## Identity

Carry the paper shift ledger’s aligned arrival column into the live board. Give late vans the strongest visual weight.

## Tokens

Use IBM Plex Sans with tabular digits throughout.

| Name | Value | Use |
| --- | --- | --- |
| heading / label | 600 at 24/32px or 12/16px | Depot headings or column labels |
| data / exception | 400 or 600 at 14/20px | Routine readings or delays and errors |
| ink / surface / divider | #19242D / #FFFFFF / #D8DEE3 | Text, table background, row rules |
| selected / warning | #005F46 / #993210 | Selection bar and check mark, or delay and error text |
| bar / pad / gutter | 4 / 8 / 16px | Selection bar width, vertical row padding, horizontal page margin |
| radius / elevation | 0px / none | Square, flat rows and headers |
| focus | 2px | Ink keyboard outline and its offset |
| row / time-column | 36 / 88px | Minimum row height and width of each time column |

## Layout and states

Fill the available width inside the gutters. Right-align scheduled and actual times in separate columns. Let “Northumberland Distribution Centre” wrap. Below 680px, pair the van ID and delay on the first line. Put labelled times on the second line and the depot beneath. Keep “47 min late” visible at 390px.

During refresh, retain the last readings with their timestamp. On failure, show “Update failed” in warning beside the timestamp. Give “No vans assigned” the full table width. Use a dash for an unknown arrival and zero only for an on-time difference.

## Anti-patterns

Filled badges around routine arrivals compete with delays. Keep ordinary times in data and ink. Set “47 min late” in exception and warning so the words and weight carry the alert even in greyscale.
```
