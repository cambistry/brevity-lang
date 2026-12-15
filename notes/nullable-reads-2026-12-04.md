# A read that can miss is nullable — 2026-12-04

Decided 2026-12-03 (the user, `a-nullable-value-bound-to-a-non-null-type-is-unchecked`). Changes
`untyped-binds-take-their-value-s-type-2026-12-02.md`, which left a list's element untyped.
Builds on `nullable-type-suffix-2026-12-01.md` (`T?`) and `bracket-access-2026-11-30.md` (a
missing key reads `null`).

## Rule

Types are honest, and caught at compile time; `as T` is the one checked narrowing.

- **A read that can miss is `T?`.** `List.at`, `List.first`, `List.last`, `find` and `xs[k]` on a
  `List[T]` give `T?`. On a `List[T?]` they give `T?` too: a null element and a missing one
  aren't told apart, and needn't be.
- **An untyped bind takes the `T?`** and carries it on: `v = List.first(xs)` is `v T?`.
- **A `T?` used as a `T` is a compile error:** a bind or a cell write of a type without null, an
  operand of arithmetic or an ordering, an arg for a param without null (a function's, a
  class's method's, a constructor's), a built-in's operand (`Text.size`, `List.size`), a field
  read or call through it, and a value put in a `List[T]` (`append`, `prepend`, `replace`, a
  list literal's item).
- **A `List[T]` holds no null:** `xs List[Integer] = [1, null]` is a compile error.
- **Three ways to a `T`:**
  - `v = List.at(xs, k) as Integer` asserts it, where the assertion is made, and fails
    `as Integer: got null` at run time. A bind's type only declares; it never narrows.
  - `List.at(xs, k) ?? 0` gives a default.
  - A guard narrows a name, as for calls through it: `if (v) { … }`, `if v != null { … }`, the
    `else` of `if v == null`, and after an early exit, `if v == null { return … }`.
- **`#{x}` of a null is the empty string,** on every target: every interpolated type has a
  text, and `""` is null's. A `T?` interpolates without a check.
- **An `if` whose branches give `T` and `T?` gives `T?`.** A branch's `v as T` gives a `T`.

## Not judged

A comparison operand (`==`, `!=`) and a lookup's needle (`List.index_of(xs, v)`,
`List.contains`): each takes a null as it is. A condition and an `and`/`or`/`not` operand are
judged by `boolean-conditions-2026-12-15.md`: a `T?` there is a presence test, a `Boolean?`
refused.

## Open

- `as` doesn't parse inside parens or brackets (`as-before-null-coalesce-and-in-parens`), so an
  assertion inside an arg or a loop condition needs a local, or a function holding it.
- An untyped bind of an `if` stays untyped (`an-untyped-bind-of-an-if-sends-its-value-untagged`),
  so a `T?` from one isn't judged where it's used.
