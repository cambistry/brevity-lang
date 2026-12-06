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

## Blocked (2026-12-06): which rule?

Found, the same on js, erlang and rust:

```brevity
f = (v Integer | Text) -> "union"
f << (n Integer) -> "int"
f(1)                          \ "union": without a value clause, dispatch follows clause order

g = (0) -> "zero"
g << (v Integer | Text) -> "union"
g << (n Integer) -> "int"
g(0)                          \ "zero", right
g(1)                          \ "int": by clause order, "union"
```

The fold of `(0)` into `(n Integer)` stands the merged clause where the value clause was, so
`(n Integer)`'s own body moves ahead of the union. So the fault is the reverse of the sketch
above: the fold target jumps forward past the clause between, not the value clause back. The
sketch's own case is right as it is: `(0)` folds into the untyped `(x)` (`sameShape` takes an
untyped param), which comes next anyway; `f(0)` is "zero", `f(1)` "any".

The question: which rule?
- **(a) Refuse** a fold past a clause that takes the value clause's call; the error names it.
- **(b) Keep order with the decline chain** (leaning): a value clause with a clause between it
  and its fold target doesn't fold. It stands in its place behind its test, and a call it doesn't
  match goes on to the later clauses that take it, by `return unhandled`'s chain
  (`src/declines.js`, built): `g(1)` is "union", `g(0)` "zero". "Could take the same call" is
  then what the decline chain already decides from the params' types. Folding stays where
  nothing is between (today's tests unchanged).
- **(c) Native value dispatch** per target: no fold at all; the most work, for nothing (b) lacks.

Done: the findings above (scratch probes, nothing on a branch). Next, once decided: a test of
`g` on every target (red today), then (b) or (a) in `src/value_clauses.js`, and the note's Open
item settled in `notes/values-in-params-2026-12-04.md`.
