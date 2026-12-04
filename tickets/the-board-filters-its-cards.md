---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/41f7120c0170d0ee31807863896fc9d57cfc59cd
---
# The board filters its cards

`/` starts a filter: typing narrows every column to the cards that match all its words, as it
goes; the arrows still move; Enter or `/` keeps it, Esc clears it; the cursor stays on its card
while that matches, else goes to the nearest column with a match (`matches`, `visible`,
`onFilterKey`, `clearFilter`). Grabbing waits until typing ends.

Split from `the-board-s-terminal-views-and-keys` (2026-12-01). The bv board builds toward the
running board: `kanban/board.mjs` is the reference for what it does, key by key, and its tests
(`kanban/__tests__/`) for the cases. Under `kanban/bv/`, a substantial part in a file of its own
(`notes/board-parts-are-actors-2026-12-01.md`), tested through the opre host.
