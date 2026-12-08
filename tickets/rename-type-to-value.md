---
created: 2026-12-08
---
# Rename `type` to `value`

Keyword change from

type T(params) {}

to

value T(params) {}

The keyword `type` should remain reserved.

## Blocked

A question for the user (2026-12-08): is `value` reserved everywhere, or only a keyword where a
declaration starts?

`value` is a name all over: a field (`@get = () -> value: n`, `:value Integer = c.get()`), a
param, a bind; 306 test files use the word, about 660 times as `value:`, `:value` or
`value T`.

- **A (my leaning): a keyword only where a declaration starts.** `value` followed by a capitalised
  name and `(` or `{` (`value T(params) {}`, `value T { … }`) declares a value type; everywhere else
  `value` stays a name. `value Point = …` (a typed bind of a name `value`) stays a bind: the `=`
  tells them apart. No test's `value` changes.
- **B: reserved everywhere,** as `type` is. Every name `value` in the tests and the board is
  renamed.

Either way `type` stays reserved, and `type T(…)` is an ordinary parse error (no migration
wording). Nothing done yet. Next, once answered: the lexer/parser keyword, every `type T` in the
tests (93 files), the board's `.bv` files and LANGUAGE_OVERVIEW/FEATURES; then the full suite and
the board's tests.
