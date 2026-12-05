# A literal in a param's place is a value the clause matches — 2026-12-04

Decided with the user (ticket `values-in-params-for-overloads`). Builds on the overload model
(`__tests__/functions/overload.md`) and clause lists (`pipe-and-clause-lists-settled-2026-11-26.md`),
whose literal heads already match values. Supersedes the named default shorthand `name: literal`
of `param-default-expressions-2026-11-10.md`.

## Decision

- **A literal where a param goes is a value the clause matches, never a default:** named,
  `(x, state: "done")`; positional, `("done")`, `(0)`. A call takes the clause only when the arg
  equals it (`==`), or one of `"done" | "closed"`; else the next clause is tried, as for a type
  that doesn't fit.

  ```brevity
  fact = (0) -> 1
  fact << (n Integer) -> n * fact(n - 1)
  ```

- **A default is written with `=`:** `(x Text = "done")`, `(status: Text = "done")`, and
  `(status: = "done")`, typed by its default.
- **A named value param binds its key** as a local of that value; a positional one binds
  nothing.
- **The values:** literals (Text, Integer, Float, Decimal, Boolean, null) and `|` of them, of one
  type and null.
- **The service document shows a value param as its type** (`state: Text`): the wire has no
  literal types, and which value picks a clause is the callee's.

## How it compiles

Every target dispatches overloads by arity and type, so the parser folds a value clause into the
next clause of its shape (same positionals, same named keys, types that take its values, the same
defaults): the two bodies become one `if` on the clause's values, the folded clause in the first
one's place. Folded from the last value clause up, the `if`s keep the order the clauses are tried
in. A value clause with no clause of its shape after it stands alone behind its test, and a call
that doesn't match fails as an unhandled one does. No target knows of value params
(`src/value_clauses.js`).

## Defaults taken

- **A class's params match no values** (an error naming the default spelling): the ticket's
  forms are function clauses, and a constructor overload's dispatch is separate.

## Open

- A clause between a value clause and its fold target whose shape differs but which takes the
  same call (untyped params) is tried after the fold target, not before.
