---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-recursive-local-function-passed-by-reference-doesn-t-build
---
# Rust: a recursive local function passed by reference doesn't build

Follow-up of `rust-a-recursive-local-function-s-destructure-has-no-generation`, found probing on
`erlang-two-handlers-local-functions-of-one-name-share-captures`.

```brevity
apply = (g Function, n Integer) -> {
  r Integer = g(n)
  return r
}
@two = (n Integer) -> {
  high Integer = 5
  f = (k Integer) : Integer -> if (k <= 1) high else k * f(k - 1)
  r Integer = apply(&f, n)
  return r
}
```

Js and erlang reply 120 for `two(4)`. Rust fails cargo (`mismatched types`), on `main` and on the
recursive-function branch alike; on `main` also `can't capture dynamic environment in a fn item`,
which that branch removes.

Want: it runs on rust. Tests: the case above on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a recursive local function passed by reference`

## Done

- **Rust:** builds and replies `120` on `main` (a87d98fb) already: `rust-a-recursive-local-function-s-destructure-has-no-generation`
  (landed) took the `fn` item's captures away, and the `mismatched types` went with later work.
  A test holds it.
- **Erlang, found adding the test:** in the ticket's `applyAny = (g Function, n Integer) -> { r
  Integer = g(n) … }`, beside handlers that bind lambdas named `g` (capturing `a`, `f`), erlang
  took the param `g` for one of those (`ctx.lambdaVarNames` is the actor's, every function's) and
  restored their captures from names unbound in `applyAny`: "variable 'A' is unbound", the whole
  script refused. `isLambdaVar` (src/codegen/erlang/expressions.js): a name whose binding is a param
  isn't one; called, it's reached through its value, its captures none of another lambda's. On
  `main` the same script fails erlang the same way.

Test: `__tests__/functions/lambda_bound_value.test.js`, "… passed by reference capturing a name",
every target: `factPassed(4)` `120`, through `applyAny` (`g Function`).

### Probed

| Shape | `main` js / erlang / rust | branch, every target |
|---|---|---|
| the ticket's: `f` recursive, capturing `high`, `applyAny(&f, n)` | `120` / compile error (unbound `A`, `F`) / `120` | `120` |
| the same through a typed `apply = (h (Integer) -> (Integer), x Integer) -> h(x)` | `120` everywhere | `120` |
| the file's other cases (`passed`, `aliased`, `fact`, `sibling`, the field reads) | erlang refused in this script | pass |
| erlang's function tests (`__tests__/functions/`, 1276) | | pass |
