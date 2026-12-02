# A rejected ticket says why — 2026-12-02

Rejecting a ticket from Review moves its line to reJected (the `rejected` list). The reason goes with it, in
the ticket, where the station that picks the ticket up reads it before the fix.

## Where it lives

In the ticket file, appended as a dated section, one per rejection:

```
## Rejected 2026-12-02

The jump skips the unfiled column.
```

The station already reads the ticket, and the ticket already holds working state (a
`## Blocked` section, a decision), so a reason beside it (`comments/<slug>`, like `claims/`)
would be one more file to read for no gain.

## How it's written

When a card moves from Review to reJected, the board asks on the status line, `Rejected because:`,
as `n` asks for a title. Enter appends the section; Esc skips it, and the move stands either
way. A longer reason, or a note on any ticket at any time, is written with `e`, which edits the
body: there is no separate comment command.

## How it's read

As part of the body: the split pane and the ticket view show it. `--print` marks a ticket with
an unanswered rejection (`!rejected`), so it stands out in a listing.

## When the fix lands

Kept as history, marked answered: the line `Answered by <commit> (<slug>).` goes under the open
`## Rejected` section, which clears the mark. A section is open until it has that line.

The fix is the rejected ticket reopened, or a follow-up ticket:
- Reopened, it lands under its own slug, and `land.mjs` answers its own open section.
- A follow-up names the ticket it answers, `land.mjs <fix> --answers <rejected>`, which answers
  that ticket's section and moves its line back to Review with the fix's.

## Open

- Whether a rejection prompt should also offer to file the follow-up at once.
