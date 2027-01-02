---
created: 2026-12-30
branch: t/fix-equal-lists-held-as-anything-compare-unequal-on-js
---
# Fix: equal Lists held as Anything compare unequal on js

Found reviewing `a-dynamic-value-is-read-by-its-slot-s-type` (2026-12-30); `main` 45ea535e2 has it.

Problem: on js `==` of two equal Lists held as Anything is `false`; erlang and rust give `true`.

```brevity
@eq = (a Anything, b Anything) -> a == b    \ [1] and [1]: js false
```

## Expect

`true` on every target: an `==` marked `byValue` compares by value (src/slot_tags.js).

Tests: a runtime test on every target.

## Done

Commit 8da3ef95c on `t/fix-equal-lists-held-as-anything-compare-unequal-on-js`.

- **Cause:** js holds a List sent in at Anything as an array, as `_bv_from_wire` reads it by its element's tag, while one made in the program is cons cells. `_bv_eq` compared only cells by value, so two arrays, or an array against cells, fell through to identity. A List made here held as Anything was already right.
- **Fix** (src/codegen/javascript/runtime/equality.js): `_bv_eq` compares a List by its elements in order, whether each side is held as cells or as an array. An array carrying a Tuple's tag (`_ty`) is still no List. The runtime only: which `==` compares by value stays the front end's (`byValue`).
- **Tests:**
  - `operators/equal_lists_as_anything.test.js`, on every target: two equal Lists sent in, two of different lengths, and one sent in against one made here.
  - `runtime/equality.test.js`: arrays, an array against cells, and a Tuple's array.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `eq([1], [1])` sent in, main / branch | false / true | true | true |
| both made here (`local`), main and branch | true | true | true |
| one sent in against `[1, 2]` made here, equal and not | true, false | true, false | true, false |
| `[1]` against `[1, 1]` | false | false | false |
| tests: the new tests on 4 targets; js; browser; dom | 220; 5144; 5094; 792 passed, shuffled | | |
