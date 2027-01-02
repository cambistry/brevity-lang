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
