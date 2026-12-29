---
created: 2026-12-07
---
# Fix: a non-collection value spreads into a tuple; a List should spread into its slots

From review of `spread-and-rest-build-a-changed-tuple` (the user, 2026-12-07;
`notes/tuple-is-a-form-2026-12-07.md`, "What spreads").

Problem: on `881fdccc` both compile. On js `BvObject.pack` takes an untagged array's elements as
positionals, so a List spreads as it should by accident, untested; a number becomes a named part, a
wrong value with no error. erlang and rust not checked.

Expect:

- A List's spread puts each element in a positional slot: `(...xs, z: 3)` with `xs = [1, 2]` is
  `(1, 2, z: 3)`. Its length is known only when it runs, so this stays a runtime merge.
- A value of a core type that isn't a collection (Integer, Boolean, …) doesn't spread: a compile
  error naming the value and its type. A type may later spread in a way of its own (Text into
  characters); none does yet.

Tests: a List's spread on js, erlang and rust (in `__tests__/core_types/tuple_spread.test.js`),
and one compile-error case per non-collection kind, asserting the rule.
