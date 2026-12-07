---
created: 2026-12-07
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

## Open: does a List spread into parens?

Settle before the code. notes/tuple-is-a-form-2026-12-07.md says "there is no open-shape type": a
shape is unknown only in a rest param (`(...args)`) and a local bound from it. A List's spread
makes a second: `(...xs, z: 3)` holds as many positionals as `xs` has elements, known only at
runtime, and a merge with it can't settle its shape at compile time (`mergedShape`). Either:

- the rule gains an exception, a List's spread being the one other open shape; or
- a List doesn't spread into parens, a compile error as a non-collection's is; it's passed whole,
  or its elements read by index. (`a, b = xs` compiles, but `a` and `b` don't take the element's
  type: `return a + b` fails asking for one. Not a way out as it stands.)

Tests: in `__tests__/core_types/tuple_spread.test.js`, the compile error for a non-collection
spread, and a List's spread at runtime on js, erlang and rust.
