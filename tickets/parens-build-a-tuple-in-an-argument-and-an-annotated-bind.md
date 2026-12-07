---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/parens-build-a-tuple-in-an-argument-and-an-annotated-bind
---
# Parens build a tuple in an argument and an annotated bind

From `notes/tuple-is-a-form-2026-12-07.md`: with no `Tuple(…)` constructor, `(1, k: 2)` must build
a tuple wherever a value may stand. Two places don't parse (2026-12-07):

- `o (Integer, Integer) = (1, 2)`: "Expected RPAREN, got COMMA". `o = (1, k: 2)` and
  `o (Integer, k: Integer) = f(1)` parse.
- `f((1, 2))`: the same error. `return (x, k: 2)` parses.

Find what else the paren-expression path refuses (a list element, an `if` branch, a pipe). The
type-driven construction in `an-annotation-constructs-its-type-from-the-initializer` (Plan)
builds on the first case.
