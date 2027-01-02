---
created: 2026-12-30
branch: t/fix-less-than-of-a-union-of-numbers-errors-on-js
---
# Fix: `<` of a union of numbers errors on js

Found reviewing `a-dynamic-value-is-read-by-its-slot-s-type` (2026-12-30); `main` 45ea535e2 has it.

Problem: on js `<` of an `Integer | Float` value errors as it runs; erlang and rust give the answer.

```brevity
@lt = (a Integer | Float) -> a < 3     \ 2.5: js an error; erlang, rust true
```

## Expect

`true` on every target.

Tests: a runtime test on every target.

## Done

Commit 2eef4b048 on `t/fix-less-than-of-a-union-of-numbers-errors-on-js`.

- **Wider than js:**
  - js errored: it read the union as an Integer (`_bv_int_op`, `BigInt(2.5)`).
  - rust compared a union's Float against an Integer literal as an Integer: `3.5 > 3` false, `3 >= 3.5` true.
  - erlang and rust had a union's `2.0 == 2` false, though one of `Float` gives true on every target.
- **Cause:** each codegen decided for itself, from the operand types, when an operand's number kind shows only as it runs, and each asked it of `Anything` alone.
- **Fix:**
  - The rule is lowered (codegen-decides-nothing): src/slot_tags.js marks a BinaryExpr with an operand of `Anything` or a union `heldOperand` (contract `BinaryExpr.heldOperand`, printed `< held`).
  - js, erlang and rust each read the mark where they tested for `Anything`, keeping their own form (`_bv_num_op`, `bv_num_op`, `bv_cmp`/`bv_eq`). The three copies of the test are gone.
- **Tests:**
  - `operators/compare_a_union_of_numbers.test.js`, on every target: `<`, `>=`, `>` and `==` with a Float and an Integer.
  - `front/values/held_operand.front.test.js`: a union, Anything, and none on `Float`.
- **Not probed:** an `Integer | Decimal` operand. A Decimal sent as `"2.5"` was refused on js and rust ("got Text") and read as a Text on erlang (false), before the fix and after. I haven't found the wire form a Decimal takes inside a union.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `lt` of 2.5, main / branch | error / true | true | true |
| `lt` of 2 and of 4 | true, false | true, false | true, false |
| `3 >= a` of 3.5, main / branch | false | false | true / false |
| `a > 3` of 3.5, main / branch | true | true | false / true |
| union `a == 2` of 2.0, main / branch | true | false / true | false / true |
| `Float` `a == 2` of 2.0 (main) | true | true | true |
| `Anything` `a == 2` of 2.0 (branch) | true | true | true |
| tests: the new test on 4 targets; front; js; erlang; rust | 20; 6052; 5141; 5141; 5141 passed, shuffled | | |
