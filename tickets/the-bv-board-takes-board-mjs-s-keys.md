---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/cdbeff11a2c2b4d82582913b31360352295c74a4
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
