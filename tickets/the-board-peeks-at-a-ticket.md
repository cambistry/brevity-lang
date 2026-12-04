---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/283f9af2781f87b9b098482d9b36d5baa701cf02
---
# The board peeks at a ticket

Enter opens the ticket under the cursor: its body wrapped to the width, scrolled by the page
keys, home and end, the arrows walking to the next card (skipping empty columns) with the peek
following; Enter or Esc closes it (`renderPeek`, `peekLines`, `onPeekKey`). `f` turns the split
pane on and off: the board above, the selected ticket below (`splitPane`).

Split from `the-board-s-terminal-views-and-keys` (2026-12-01). The bv board builds toward the
running board: `kanban/board.mjs` is the reference for what it does, key by key, and its tests
(`kanban/__tests__/`) for the cases. Under `kanban/bv/`, a substantial part in a file of its own
(`notes/board-parts-are-actors-2026-12-01.md`), tested through the opre host.
