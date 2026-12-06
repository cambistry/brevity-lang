---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/blocked-is-a-toggle-rather-than-a-status-column
---
# Blocked is a toggle rather than a status/column

A ticket in WIP should stay in place and toggle Blocked on or off, while keeping the workstation claim (as at present)

UI TBD. Perhaps the word Blocked inside the workstation tag ... `[mpb: Blocked]`?

## Decisions (defaults taken, 2026-12-06)

- **The flag:** `.kanban/blocked`, one slug per line, outside `lists/`: a ticket's column stays
  the one list holding it, and the flag is beside it. The Blocked column is gone (`columns`,
  `lists/blocked`); the tickets in it go back to WIP, flagged, once this lands.
- **A flagged ticket keeps its claim** in WIP, as now; its tag reads `[pro3: Blocked]`.
- **The board toggles it** on the selected WIP card (a key, named in the help).
- **The work order:** "resume" is my unflagged WIP ticket; "unblock" is a flagged one of mine
  whose blocker has resolved (its flag cleared). `claim.mjs block <slug>` / `unblock <slug>` set
  and clear it and push, as a claim does. Memory's Blocked rules follow.

## On landing

The board's data on `kanban` changes with it, once `main` has it (the code before it still reads
the Blocked column): each slug in `lists/blocked` appended to `lists/active` and written to
`blocked`; `lists/blocked` removed; the `blocked  Blocked` line dropped from `columns` (and from
`~/code/kulakanban`'s own `columns`). Until then a ticket in the Blocked column has a void claim
under the new `claim.mjs`.
