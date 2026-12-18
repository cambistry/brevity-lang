---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-named-arg-to-a-lambda-given-to-an-inlined-function-is-dropped
---
# Rust: a named arg to a lambda given to an inlined function is dropped

Found working `rust-a-lambda-s-own-rest-param-doesn-t-build` (2026-12-09).

```brevity
apply = (f (Integer, k: Integer) -> (Integer)) -> { return f(1, k: 2) }
@r = { return apply((x Integer, k: Integer) -> { return x + k }) }
```

js and erlang reply `3`; rust replies `ex: error`. A function given a lambda is inlined at its call
(`handleTypedAssign_ActorFnCall`), and a call of the lambda inside it binds the lambda's params
from its positional args only (`genExprResolvingFunctions`: `expr.args.filter(a => a.type !==
'NamedArgsBag')`, then by position), so `k` gets the next positional, none. That branch makes a
call through a function value carry its named args (`callFnCode`'s payload); the inlined path still
drops them, silently. A test on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a named arg to a lambda given to a function`

## Done

On `t/rust-a-named-arg-to-a-lambda-given-to-an-inlined-function-is-dropped`.

- On `main` (2bfac507) `apply` isn't inlined: the lambda reaches it as a value, and its
  `f(1, k: 2)` takes the function-value call (src/codegen/rust/expressions.js), which sent the
  positional args alone (and none at all for `f(k: 5)`). It sends its named args last, in a map,
  as a handler call does, with or without positional ones.
- A lambda's arm bound each param by its index among all params, so a named one read a
  positional slot. A positional param is read by its place among the positional ones, a named one
  by its key; a lambda with a named param splits its args by their tags as a handler does
  (`BvObject::args(…, true)`) (genRustLambdaArms, src/codegen/rust/handlers.js).
- Tests on every target, `functions/lambda_value.test.js`: a named arg to a lambda given to a
  private function (`3`), a call with a named arg alone (`5`), and one made by an instance the
  lambda was passed to (`12`).

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `apply((x Integer, k: Integer) -> { return x + k })`, block body (ticket) | `3` / `3` / `ex: error` | `3`, all |
| the same, expression body | `21` / `21` / `ex: error` | `21`, all |
| `f(k: 5)`, a named arg alone | not run | `5`, all |
| `k.withNamed(…)`, called by an instance | not run / not run / `ex: error` | `12`, all |
| a local lambda `g(1, k: 2)`; `applyPos` positional only | not run / not run / `3`, `3` | `3`, `3`, all |
