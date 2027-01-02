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
