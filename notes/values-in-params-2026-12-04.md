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

A function's clauses are a match sequence: tried in order, the first that takes the call runs.
Nothing about a clause's shape changes that (the user, 2026-12-06).

Every target dispatches overloads by arity and type, so where it keeps that order the parser
folds a value clause into the next clause of its shape (same positionals, same named keys, types
that take its values, the same defaults): the two bodies become one `if` on the clause's values,
the folded clause in the first one's place. Folded from the last value clause up, the `if`s keep
the order. A fold is only that: it never moves a clause past another.

Where a clause stands between a value clause and the next of its shape, the value clause doesn't
fold. It stands in its place behind its test, and a call it doesn't match goes on to the later
clauses that take it, by `return unhandled`'s chain (`src/declines.js`,
`return-unhandled-2026-12-04.md`):

```brevity
g = (0) -> "zero"
g << (v Integer | Text) -> "union"
g << (n Integer) -> "int"
g(0)        \ "zero"
g(1)        \ "union"
```

A call no clause takes fails as an unhandled one does. No target knows of value params
(`src/value_clauses.js`).

## Defaults taken

- **A class's params match no values** (an error naming the default spelling): the ticket's
  forms are function clauses, and a constructor overload's dispatch is separate.
