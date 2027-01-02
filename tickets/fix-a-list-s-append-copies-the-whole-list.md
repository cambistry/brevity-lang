---
title: "Fix: a `*List`'s `append!` copies the whole List, so building one is quadratic"
branch: t/fix-a-list-s-append-copies-the-whole-list
---
# Fix: a `*List`'s `append!` copies the whole List, so building one is quadratic

Problem: `xs.append!(v)` on a `*List` lowers to `xs <- List.append(xs, v)`, and the js runtime's `_bv_list_append` walks the List into an array, pushes one value and builds every cell again (`_List.from`). A loop of n appends copies n²/2 cells. The web board builds `lists` in `site/board/copy.bv` so (`lists <- List.append(lists, l)`). Its List is short, but a long one is quadratic as a `*Map`'s writes were.

Expect: an append to a `*List` no other value holds takes O(1), on every target, as `fix-a-map-s-put-copies-the-whole-map` made a `*Map`'s writes. A List read out into another value (bound, passed, returned, sent) keeps its values when the cell is written after. The front end marks the cell's writes in place as it marks a Map's (src/in_place_writes.js). A js List is cells that share their tails (`1 >> xs` shares `xs`), so an append in place needs a List that another List's cells can't reach, or a representation of its own.

## Done

- `src/in_place_writes.js` marks a cell's `append` of its own value in place (`ListMethodExpr.inPlace`), as it marks a Map's `put` and `remove`. It marks the cell's declaration with its kind, `inPlace: 'Map' | 'List'`. A read that keeps nothing of the List (`size`, `empty?`, `at`, `first`, `last`, `contains`, `index_of`, `append`) passes. The board's `lists <- List.append(lists, l)` has the same lowered shape, so it's marked too.
- **js** (`runtime/map.js` `_bv_list_append_own`): an own List takes the value at its last cell, which its head records as `_bv_last`. A List another value may hold is copied once, and the copy is the cell's own. A read keeping the List drops the mark (`_bv_share`). So a List whose cells another List shares (`List.prepend(xs, 7)`) is never written.
- **rust** (`bv_list_append_owned`): takes the List out of its store, pushes the value and puts it back. A passing read borrows the List where it's held.
- **erlang** keeps `Xs ++ [V]`, because an erlang list takes no append in place. That's filed as `fix-erlang-s-list-append-copies-the-whole-list` in Exterminate.
- Tests:
  - `__tests__/core_types/list_in_place.test.js` covers a loop of appends, and a List that's bound, passed, kept in another cell or the tail of another, then 20,000 appends to a function's own cell. It passes on js, erlang, rust and browser.
  - `in_place_writes.front.test.js` has a List describe. The contract gains `ListMethodExpr.inPlace`.

### Probed

20,000 appends to a function's own cell (`many 20000`), each time a whole probe run with its compile included:

| target | main | branch |
|---|---|---|
| js | 4.41 s | 0.36 s |
| rust | 15.0 s | 0.71 s |
| erlang | unchanged (`++`) | unchanged |

Every reply matched on both, and on every target.

### Readying found

The board's `print` test failed to build on rust (E0500). A passing read borrowed the cell's store while its other arg, an interpolation calling the actor's own function, needed `&mut self`. On rust, a passing read of a List or a Map now holds its other args in `let`s first, except a name, which borrows nothing. `list_in_place.test.js`'s `named!` covers it, and fails without the fix. Filed while probing: `fix-an-own-function-s-integer-reply-as-a-list-function-s-arg-fails-to-build-on-rust` (Exterminate), already on `main`.
