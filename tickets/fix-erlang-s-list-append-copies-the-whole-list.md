---
created: 2027-01-01
after: fix-a-list-s-append-copies-the-whole-list
---
# Fix: erlang's `*List` `append!` copies the whole List, so building one is quadratic

Problem: `fix-a-list-s-append-copies-the-whole-list` made a `*List` cell's `append!` O(1) on js and rust, by the front end's marks (src/in_place_writes.js: the append `inPlace`, the cell's declaration `inPlace: 'List'`, a read keeping nothing of the List `passing`). erlang ignores them: its append is `Xs ++ [V]`, which copies `Xs`, so 20,000 appends to a cell copy 2×10⁸ list cells.

An erlang list takes no append in place. The cell needs a representation of its own, for example its front in its process-dictionary key and its pending appends reversed under `{bv_back, Key}`, with any read flushing them and any other write clearing them. But erlang reads a cell's key directly at about 25 sites (`get(${erlStateKey…})`, `get(${erlRefKey…})`, `get(${erlSetTarget…})`: reply fields, captures, launches, the runtime's state ops) and writes it at 28, so each would have to go through one read and one write of a cell.

Expect: an append to a `*List` no other value holds takes O(1) amortized on erlang, with every read of the cell, the runtime's between turns included, seeing every append. `__tests__/core_types/list_in_place.test.js` keeps passing, and its `many 20000` runs in linear time on erlang.
