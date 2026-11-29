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
