---
created: 2026-12-30
branch: t/fix-a-function-value-in-a-map-of-anything-goes-out-as-text-on-js
---
# Fix: a function value in a Map of Anything goes out as Text on js

Found reviewing `a-dynamic-value-is-read-by-its-slot-s-type` (2026-12-30); `main` 45ea535e2 has it.

Problem: on js a function value in a `Map[Text, Anything]` goes out as escaped Text; erlang and rust
give its own `%f` tag.

```brevity
@m = {
  m Map[Text, Anything] = { "a" => (x Integer) -> x }
  return m
}
```

## Expect

Its own `%f` tag on every target, as in a List of Anything.

Tests: a runtime test on every target.
