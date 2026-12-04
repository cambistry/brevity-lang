---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/c4bdfc331bc1c442c6b1c4307570937180d7ca39
---
# The board prints itself

`--print [status…]` writes the board as text and exits, all of it or the statuses named
(`boardText`, `printBoard`): what `npm run board -- --print` gives.

Split from `the-board-s-terminal-views-and-keys` (2026-12-01). The bv board builds toward the
running board: `kanban/board.mjs` is the reference for what it does, key by key, and its tests
(`kanban/__tests__/`) for the cases. Under `kanban/bv/`, a substantial part in a file of its own
(`notes/board-parts-are-actors-2026-12-01.md`), tested through the opre host.
