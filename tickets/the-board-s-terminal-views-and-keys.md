---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/09544bcaea61416450e232213ae217c35996fe9a
---
# The board's terminal views and keys

The real board's terminal UI, under `kanban/bv/`, on its model
(`the-board-model-places-cards-in-columns`) and the terminal actor (`kanban/bv/terminal.mjs`): the
board view (a window of columns, a cursor, grab and drop), the ticket view, the keys
(`BOARD_KEYS` in `kanban/speculative/board.bv`), and painting on resize and on each change the
watches report. Design reference: `kanban/speculative/board.bv` (`BoardView`, `TicketView`).

Structure (2026-12-01, the user): a substantial class goes in a file of its own under
`kanban/bv/`, reached with `use`, so it runs as its own actor and the board's parts talk across
actors. Less efficient, but the board dogfoods the language, and cross-actor messaging is its heart.

## Scope (2026-12-01)

The bv board builds toward the running board (the user, 2026-12-01), so `kanban/board.mjs` is the
reference, not the speculative `BoardView`. This ticket is the board view and its cursor:

- the layout: as many columns as fit, 40 to 50 wide, one below a 45-wide screen
  (`columnsThatFit`, `layout`), the window of columns following the cursor (`leftColumn`);
- a column: its name and count, its cards as wrapped lines (`cardLines`), scrolled so the
  cursor's card shows whole (`scrollTop`), the cursor's row remembered per column;
- the cursor: arrows and `h j k l`, page keys, `g` / `G`, home and end (`moveCursor`, `stepRow`);
- painting on the terminal's size and on each change the model reports; `q` and ctrl-c leave.

The rest of what the running board does is split out, in Queued in this order:
`the-board-grabs-drops-and-moves-a-card`, `the-board-peeks-at-a-ticket`,
`the-board-filters-its-cards`, `the-board-makes-deletes-and-copies-a-ticket`,
`the-board-shows-and-releases-claims`, `the-board-prints-itself`. Editing and GitHub have their
tickets already.

## Written around compiler faults (2026-12-01)

Each is filed; restore the plain form as each lands:
`js-gives-null-for-an-if-nested-in-an-else-bound-as-a-value` (`else if` chains in `view.bv`),
`a-loop-is-written-in-an-if-s-block` (`rowAtLine` a function of its own),
`a-sub-handler-s-param-named-as-a-cell-reads-the-cell` (the columns' cell is named `board`).
