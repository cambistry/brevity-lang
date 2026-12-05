---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/bfccc9dabafbaedc5e7129e1508b5584f0a44ad3
---
# Is there any reason that the board columns are stored on main and not on the .kanban branch?

Seems like purely a display/ux concern, not model.

## Answer (2026-12-05)

No reason now. `kanban/columns` came to `main` with the app in 294a1c24 ("board app and columns
move to main", 2026-11-24), when the `kanban` branch held only `lists/` and tickets were still on
`main`; it moved as the app's file, and no note gives it a reason. Since then tickets moved to
`kanban` too, and the columns are the board's data as much as its lists: their names and order
are display, and every station's board would take a change on its next sync, as with a move,
where today a change lands on `main` ("Update columns", three times so far).

What does tie them to code: the scripts and the board know some statuses by slug (`inbox`,
`queued`, `active`, `blocked`, `review`, `rejected`), wherever the file is.

## Decision (2026-12-05, the user): move it

"Make it so." The columns file is `.kanban/columns`, on `kanban`; the board reads it there, with
no fallback to `main`'s, and `kanban/columns` on `main` goes.
