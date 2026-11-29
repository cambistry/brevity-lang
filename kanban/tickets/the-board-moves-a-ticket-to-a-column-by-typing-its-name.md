---
created: 2026-11-29
---
# The board should move a ticket to a column by typing the column's name

From the user, 2026-11-29. `kanban/board.mjs`.

Want: a quick-move mode for the selected ticket.

- Enter the mode on the current ticket.
- Type enough of a column's name to pick it, case-insensitive. Until a name is typed out, the
  pick is the first match in alphabetical order.
- Enter: the ticket moves to the top of that column and stays selected (grabbed), as a grab does.
- Space: drops it there.
- Esc: reverts, the ticket back where it was.

To settle: the key that enters the mode (free keys today: `KEYS` in `board.mjs`); whether a
column matches on its name, its slug, or both; how the pick shows while typing (the column
highlighted, the typed text in the footer, as the filter shows `/`).
