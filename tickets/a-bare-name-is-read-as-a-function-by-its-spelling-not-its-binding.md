---
created: 2026-12-24
---
# Fix: A bare name is read as a function by its spelling, not its binding

Found in review of `the-front-end-types-once` (2026-12-24); on `main` too.

Problem:

```brevity
@g = {
  q = (x Integer) -> x
  return List.map([1], (q) -> q)    // the identity: expect [1]
}
```

Refused on js, erlang and rust: `'q' takes arguments — call it 'q(…)', or use &q for the function
itself`.

`lowerBareCalls` (src/bare_calls.js), the rule that a bare function name is its call with no args
(`bump!`), decides whether an identifier names a function by looking the name up in a table of
functions by spelling (`resolve(name)`, `byName.get(name)`), never by the identifier's binding. The
lambda's param `q` is taken for the enclosing local lambda `q`. A param shadowing a function of no
params would be turned into a call of it.

`the-front-end-types-once` fixed the same thing for a reference (`&q`, `FnRef.reaches`, by its
binding); the bare read takes its own path.

## Expect

- Whether a bare name is a call is decided by its binding, once names are resolved: a name bound
  to a function of no required params is its call; one bound to a param, a local value or a cell
  is a read.
- `front` tests: the shape above (`[1]`), a param shadowing a function of no params (read, not
  called), and the bare call of a function (`bump!`) still lowered.

## The lambda's param's type (the user, 2026-12-24)

Expect: in the shape above, the lambda's `q` "should be typed Anything, since inferred from the
untyped List": `[1]` has no element type written, so what `List.map` hands its function is
`Anything`.

Problem: the typer gives `Integer` (the literal's element).

That is a rule about a List literal's element type, wider than this ticket; this ticket's fix (a
param is read, never called) holds either way. To settle with it: a `front` test of the param's
type, by the rule decided.

## Closed (2026-12-29)

Merged into `a-name-is-taken-for-another-of-its-spelling`.
