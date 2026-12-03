---
created: 2026-12-02
---
# The bv board should take board.mjs's keys, `j` jump and `{ } [ ]` among them

From a comparison of `kanban/board.mjs` (B) with `kanban/bv` (2026-12-02). B's keys postdate the
bv tickets (`cc1648e4`, `c5e71444`).

Today, in `kanban/bv/__main__.bv`:
- `j` moves down (`:699, 931, 996`): there is no jump. In B, `j` jumps to a column by its key, as
  `m` picks one (B:556-578); while carrying, `j` is `m`.
- `{` `}` (leftmost and rightmost column, carrying too, never into unfiled, B:1268-1275) and
  `[` `]` (top and bottom of a column, B:1193-1194) do nothing.
- `h j k l g G` move, in browse, carry and peek (`:993-1000, 696-703, 927-946`). B has none of
  them: its tests say `k` does nothing and `g` `G` are no keys (`kanban/__tests__/move.test.js`).
- While carrying, `f` does nothing and `q` is ignored; B toggles split, and quits after cancelling
  the carry (B:1146, 1293).
- The hint lines drop `j jump to`, and the filter's drops `e edit` (B:904-905 vs `:433-435`).

Want: B's keys and hints, exactly; `kanban/README.md`'s Board section is the reference.

Decided (the user, 2026-12-02): the vim keys (`h j k l g G`) go, though the bv board is now
the live one.

## Blocked

Done and green on `t/the-bv-board-takes-board-mjs-s-keys` (view tests 29, board suite 192): `j`
jump (`Jump to:` line), `{ }` and `[ ]`, `j`/`f`/`q` while carrying, the vim keys gone, B's hint
lines. It can't land: the main checkout holds uncommitted edits to every `kanban/bv` file (a sweep
dropping local type annotations that inference covers), overlapping `kanban/bv/__main__.bv`. Once
that sweep is committed: rebase onto main (resolve `__main__.bv` in the sweep's style), board
suite, land with `--test "npm run test:board"`.
