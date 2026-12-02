# `as` against `??` and the other operators — 2026-12-01

Decided with the user (ticket `as-before-null-coalesce-and-in-parens`). Builds on
`session-2026-11-01-as-renders-or-fails.md` (what `as` does to a value).

## Decision

- **`as` binds tighter than `??`, looser than arithmetic and comparison.** `a + b as T ?? d` is
  `((a + b) as T) ?? d`: coerce, then default. `g(1) + 10 as Integer` coerces the sum, as it
  always read.
- **On the right of `??` too:** `d ?? a as T` is `d ?? (a as T)`.
- **`(x as T)` is a value in any position.**
- A whole value's `as` with no `??` after it is its statement's (`x T = v as T`, `return v as T`),
  as before: a bind's checks on it (a declared type that conflicts) stand.

## Reasons

"Coerce, then default" is the useful reading: `a as Text? ?? "none"`. The other grouping,
`a as (Text? ?? …)`, isn't a type. Coercing past `??`'s default (`(d ?? a) as T`) would coerce a
default that needs none.

## Consequences

An operand's `as` is bound first, as a call arg's is (`f(x as T)`): before the statement, so on
the right of `??` it runs even when the left isn't null. A failing `as` there fails the statement
although its value wasn't needed. Make the right a separate statement where that matters.

The useful target before `??` admits null (`T?`): `null as T` can only fail, and is a compile
error when provable.
