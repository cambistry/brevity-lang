---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-spread-of-a-non-collection-is-a-compile-error
---
# A spread of a non-collection is a compile error; a List's spread is tested

From `spread-and-rest-build-a-changed-tuple` (landed 3f060c4f), whose decisions made both of these
wanted before acceptance; it landed without them.

- What spreads into parens: a tuple; a List, its elements into positional slots
  (`(...xs, z: 3)` with `xs = [1, 2]` is `(1, 2, z: 3)`). A value of a core type that isn't a
  collection (Integer, Boolean, …) doesn't spread: a compile error. No type spreads in a way of
  its own yet (Text into characters may later).
- On `main`, `(...n, z: 3)` with `n Integer` compiles. On js `BvObject.pack` takes the number as a
  named part, silently wrong.
- `(...xs, z: 3)` with `xs List[Integer]` compiles, and on js spreads as wanted only by accident
  (`BvObject.pack` takes an untagged array's elements as positionals). Untested anywhere.

## Decision (the user, 2026-12-07)

A List doesn't spread into parens, for now: a compile error, as a non-collection's is, so every
tuple's shape stays known at compile time. What supporting it would take is
`consider-a-list-spreading-into-parens`.

Tests: in `__tests__/core_types/tuple_spread.test.js`, the compile errors for a non-collection's
and a List's spread.
