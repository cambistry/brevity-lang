---
created: 2026-12-09
---
# A tuple alone in a call's parens should be its args

Design: `notes/opre-one-slot-tuple-2026-12-09.md`, "The same rule in source".

Expect: `f((1, 2))` and `f(1, 2)` are one expression, a call of arity 2. A rule of syntax, not of
overloading: an overload on arity 1 against arity 2 stands, and neither call is arity 1.

Today: `f((1, 2))` is a call of arity 1. With `f = (a Integer, b Integer) -> a * 10 + b`,
`@two = () -> f((1, 2))` fails to compile: "'f()' call doesn't match any function signature:
(Integer, Integer). Got 1 positional." (`g((5))` with one param already works: `(5)` is `5`.)

Found by `opre-a-one-slot-tuple-should-travel-as-its-value`.

Done when: a parenthesized tuple that is a call's whole content is that call's args, on every
target, with a test that `f((1, 2))` and `f(1, 2)` reply alike, and one that an overload on arity
1 against arity 2 picks arity 2 for both.

## Note (2026-12-16)

Building it collides with `__tests__/core_types/tuple_parens.test.js`: `sum = (o (Integer,
Integer))` called `sum((n, 2))`, arity 1 today, arity 2 by this rule. That param is no longer a
legal form (`notes/a-tuple-shape-types-only-a-function-2026-12-16.md`): its removal is
`a-bound-name-is-never-typed-by-a-raw-tuple-shape` (To Do), after which this rule has nothing to
collide with. `overloads-are-tuples-a-the-paren-syntax` built only `f(())` as `f()`.

## A case for it (2026-12-16)

`a-bound-name-is-never-typed-by-a-raw-tuple-shape` dropped `tuple_spread.test.js`'s "a spread in an
argument" (`total((...a, z: 3))`, `total` taking a param of a shape): with no shape param, a tuple a
spread builds in a call's parens has no form until this rule. Expect: add it back here, against
named params: `total = (x: Integer, y: Integer, z: Integer) -> x + y + z`, `a = (x: n, y: 2)`,
`total((...a, z: 3))` replies `n + 5`.
