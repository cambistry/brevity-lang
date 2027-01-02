---
created: 2026-12-30
branch: t/fix-a-function-value-from-another-actor-or-the-wire-held-as-anything-goes-out-as-text-on-js
---
# Fix: a function value from another actor or the wire, held as Anything, goes out as Text on js

Found reviewing `a-dynamic-value-is-read-by-its-slot-s-type` (2026-12-30); `main` 45ea535e2 has it.

Problem: a function value another actor hands out, or one sent in at an `Anything` param, held as
Anything, goes out on js as escaped Text; rust does so for an inner actor's. erlang gives its own `%f` tag.

```brevity
A = actor { h = { 5 }; @give = { return &h } }
idA = (a Anything) -> a
@fromA = { return idA(A.give()) }    \ js: Text, escaped; erlang: ['%f', …]
@inbound = (a Anything) -> a         \ sent a '%f' value: js Text
```

## Expect

Its own `%f` tag on every target.

Tests: a runtime test of each on every target.
