---
created: 2026-12-01
---
# Design: `self` inside a tuple or structure type

Found migrating tests for `return-types-in-the-function-header`.

Today: a function returning `(self, n)` has no header type: `: (self, Integer)` and `: (@Box,
Integer)` don't parse, and `: (Box, Integer)` means a Box, not this one (and can name another `Box`
in scope).

Expect: not decided.

Decide: whether `self` is a type in a tuple or structure (`: (self, Integer)`,
`: (me: self, n: Integer)`), as it is today alone (`: self`).
