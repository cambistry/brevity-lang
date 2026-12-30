---
created: 2026-12-29
children: a-literal-arg-to-an-overloaded-function-picks-its-clause-differently-per-target, fix-a-cell-read-before-its-first-set-replies-differently-per-target, a-value-that-isn-t-a-scalar-interpolates-differently-on-each-target, erlang-a-new-carrying-non-ascii-text-arrives-mangled, rust-a-text-if-of-a-literal-beside-a-recursive-call-s-concat-doesn-t-build, js-a-main-of-only-use-lines-builds-no-actor, the-reader-takes-an-unreduced-inner-ty
---
# The targets should agree

Today: an overload's clause for a literal arg, a cell read before its first set, a non-scalar's interpolation, non-ASCII text in an erlang `$new`, a rust Text `if` beside a recursive concat, a js main of only `use` lines, and the reader's inner `[T]` each behave differently per target.

Expect: one behaviour on every target, decided in the front end where it is a shared rule.

## Order

`the-reader-takes-an-unreduced-inner-ty` has a branch of its own: its work moves onto this one.

- `a-literal-arg-to-an-overloaded-function-picks-its-clause-differently-per-target`
- `fix-a-cell-read-before-its-first-set-replies-differently-per-target`
- `a-value-that-isn-t-a-scalar-interpolates-differently-on-each-target`
- `erlang-a-new-carrying-non-ascii-text-arrives-mangled`
- `rust-a-text-if-of-a-literal-beside-a-recursive-call-s-concat-doesn-t-build`
- `js-a-main-of-only-use-lines-builds-no-actor`
- `the-reader-takes-an-unreduced-inner-ty`

`an-overload-of-text-against-an-actor-type-fails` merged into `a-literal-arg-to-an-overloaded-function-picks-its-clause-differently-per-target` (2026-12-29).
