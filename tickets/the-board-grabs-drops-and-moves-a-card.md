---
created: 2026-12-01
---
# The board grabs, drops and moves a card

Space grabs the card under the cursor and drops it; the arrows, page keys, home and end carry a
grabbed card (`moveGrabbed`), Esc puts everything back as it was at the grab (`cancelGrab`), and
Enter drops. `m` asks for a column by its typed name and moves the card there (`startMove`,
`movePick`, `onMoveKey`). A drop is `Board.place!`. A grabbed card shows as grabbed.

Split from `the-board-s-terminal-views-and-keys` (2026-12-01). The bv board builds toward the
running board: `kanban/board.mjs` is the reference for what it does, key by key, and its tests
(`kanban/__tests__/`) for the cases. Under `kanban/bv/`, a substantial part in a file of its own
(`notes/board-parts-are-actors-2026-12-01.md`), tested through the opre host.
