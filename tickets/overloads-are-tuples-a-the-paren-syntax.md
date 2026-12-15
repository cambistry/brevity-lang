---
created: 2026-12-15
---
# Overloads are tuples, Stage A: clause lists in parens

Stage A of `overloads-are-tuples` (design: `notes/overloads-are-tuples-2026-12-15.md`, "Building
it"). Syntax only: every clause list means what it does today.

```brevity
v Integer = k |> (
  "enter" | "esc" -> 1
  (t > 5) -> 3
  else -> 4
)
```

Want:
- The `(` branch of primary-expression parsing takes clauses (`clauseAhead`, `parseClause`) and
  hands them to `lowerClauseList`, as the `[` branch does today; that branch loses its clauses, so
  `[ "a" -> 1 ]` fails as an ordinary parse error (no detector).
- One clause per line, or comma-separated on one line; several bare heads (`0, y -> y`) only as a
  whole line of a multi-line group, `((0, y) -> y, else -> 0)` on one. A group of one clause is
  that function.
- `[&f, &g]` is a List: calling it is an ordinary type error. A bare value entry in a List is a
  List element. Each with a test, replacing today's internal error
  (`No type for this FunctionCallExpr`).
- **`()` is a value wherever a value stands:** the empty tuple, which is the empty overload.
  Today it parses only as `() -> …`, `f()` and `return ()`; `x = ()` is "Unexpected token in
  expression: RPAREN". The typed empty overload is `f (Integer) -> (Text) = ()`; `Function()`
  stays beside it. A call of an empty overload is `unhandled`.
- **`() |> fn` calls `fn` with no args** (`fn(())`, a tuple alone in a call's parens being its
  args): with `fn = () -> "winning"` it replies `"winning"`, bare `fn` or `&fn`. The `fn(())` half
  is `a-tuple-alone-in-a-call-s-parens-is-its-args`'s rule: built there, or here if it hasn't
  landed.
- Migrated in one piece: `__tests__/functions/clause_lists.test.js`, the `|> [` uses in
  `__tests__`, the `= []` empty overloads, `__tests__/functions/overload.md`,
  `__tests__/classes/index.md`, `kanban/speculative/board.bv` and its README.
- A test that each paren form keeps its reading: grouping, a tuple, lambda params, a lambda in
  parens.
- Gate: generated code identical to `main`'s over the migrated tests; `npm run test` green.

## Decided (the user, 2026-12-15)

- **The term is "overload"** in errors and docs, from this stage on ("In an overload, …").
- **`= ()` and `Function()`** both spell the typed empty overload.
