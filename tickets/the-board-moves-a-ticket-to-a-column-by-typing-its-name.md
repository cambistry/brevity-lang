---
created: 2026-11-29
---
# The board should move a ticket to a column by typing the column's name

From the user, 2026-11-29. `kanban/board.mjs`.

Want: a quick-move mode for the selected ticket.

- Enter the mode on the current ticket: `m` (the user, 2026-11-29; free in `KEYS`).
- Type enough of a column's name to pick it, case-insensitive. Until a name is typed out, the
  pick is the first match in alphabetical order.
- Enter: the ticket moves to the top of that column and stays selected (grabbed), as a grab does.
- Space: drops it there.
- Esc: reverts, the ticket back where it was.

## Decisions (2026-11-29)

- **A column matches on its name or its slug,** case-insensitive.
- **While typing, the ticket itself moves:** to the top of the column picked so far, selected,
  and the view scrolls to keep it in sight. No separate highlight. Enter keeps it there,
  grabbed; Space drops it; Esc puts it back where it was.

## Done (2026-11-29)

- `m` in `kanban/board.mjs` (`startMove`, `onMoveKey`, `movePick`): the ticket is grabbed and
  each key moves it to the top of the first column, alphabetically by name, whose name or slug
  starts with what's typed, ignoring case; the view follows it. A key no column starts with
  leaves it and says so; backspace to nothing puts it back. Enter keeps it grabbed (arrows
  carry it on), space drops it, Esc puts it back. The status line shows `Move to: …  → Column`.
  `kanban/README.md` lists it.
- Tests: `kanban/__tests__/move.test.js`. Run by hand in a pty against a scratch board: typing,
  backspace, a key with no match, Enter then space, Esc.
- `kanban/bv/git.mjs` and `terminal.mjs` read a List to its end, the empty List (an empty array):
  since `js-an-empty-list-equals-null` they read one cell past it.
