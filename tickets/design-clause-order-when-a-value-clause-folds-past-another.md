---
created: 2026-12-05
---
# Design: clause order when a value clause folds past another

From review of `values-in-params-for-overloads` (`fd19a203`); the open question in
`notes/values-in-params-2026-12-04.md`.

Clauses are tried in order. Value params compile by folding a value clause into the next clause
of its shape (`src/value_clauses.js`), so no target's dispatch changes. A clause between the two,
of another shape, that takes the same call is then tried after the fold target, not before:

```brevity
f = (0) -> "zero"
f << (x) -> "any"            \ untyped: takes 0 too
f << (n Integer) -> "int"    \ the fold target of (0)
f(0)                         \ by clause order "zero"; as folded, which?
```

Needs a design pass before code. Options to weigh:

- **Refuse it:** a value clause may not fold past a clause that could take the same call; the
  error names the clause in between and says to move one.
- **Fold where order is kept:** fold the value clause into the first later clause that takes
  its call, whatever its shape, or stand it alone in place behind its test.
- **Dispatch values natively:** each target's clause dispatch learns value tests, so no folding.
- What "could take the same call" means with untyped params, unions and defaults, decided at
  compile time.

Done when the rule is decided in the note, then built and tested on js, erlang and rust (one
ticket or a follow-up).

## Related (2026-12-05)

`return unhandled` (`implement-return-unhandled-bv-equivalent-of-a-guard`, `dd00d941`,
`notes/return-unhandled-2026-12-04.md`) already goes on to the later clauses "of any shape that
takes its args", inlined behind their tests (`src/declines.js`), a value clause tested by its
value. That is the second option above, built: a value clause's fold could reuse it.
