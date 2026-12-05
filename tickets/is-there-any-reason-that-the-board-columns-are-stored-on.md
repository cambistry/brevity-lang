---
created: 2026-12-05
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

## Blocked (2026-12-05): move it?

Moving it means: `.kanban/columns` committed on `kanban` (outside my standing authority there,
which is ticket files and their list lines), the bv board reading it there (`kanban/bv/model/lists.bv`,
`File[Lines]("../../columns")`, and the tests' fixtures, 19 places), the fallback
`kanban/board.mjs` (`COLUMNS_FILE`), `kanban/profile-bv.mjs` and `fuzz-replay.mjs`, the README, and
`~/code/kulakanban`, which copies `columns` with the app today and would keep its own in its data.
`kanban/columns` on `main` then goes.

Leaning: move it, reading `.kanban/columns`, with no fallback to `main`'s: one place for it.
Done: nothing; no worktree.

DECISION

Make it so.
