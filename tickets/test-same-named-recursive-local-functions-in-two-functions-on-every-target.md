---
created: 2026-12-08
---
# Test same-named recursive local functions in two functions, on every target

Follow-up of `erlang-two-handlers-local-functions-of-one-name-share-captures`. Starts once
`rust-a-recursive-local-function-s-destructure-has-no-generation` has landed: rust builds a
recursive local function only with it.

That ticket's own case, the recursive form, is untested: on `main`, rust can't build a recursive
local function that captures or destructures. Its fix is tested in its non-recursive form
(`__tests__/functions/lambda_bound_value.test.js`, "called by another local function, beside
another function's of the same name").

```brevity
two = () -> (1, 2)
@fact = (n Integer) -> {
  f = (k Integer) : Integer -> {
    a, b = two()
    return if (k <= 1) b else k * f(k - 1)
  }
  r Integer = f(n)
  return r
}
@captures = (n Integer) -> {
  low Integer = 3
  f = (k Integer) : Integer -> if (k <= 1) low else k * f(k - 1)
  r Integer = f(n)
  return r
}
```

Tests: `fact(4)` replies 48 and `captures(4)` 72, every target, beside the recursive cases in
`__tests__/functions/inlined_bodies.test.js`.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a recursive local function destructuring, beside another of its name`
- `program: a recursive local function capturing, beside another of its name`

## Blocked

Waits on `rust-a-recursive-local-function-passed-by-reference-doesn-t-build` (readying next; its
branch has the fix). The test (WIP on `t/…`, `__tests__/functions/inlined_bodies.test.js`,
"recursive local functions of one name in several functions: destructuring, capturing":
`factNamed(4)` `48`, `capturesNamed(4)` `72`, `twoParams(4)` `24`) passes on js, rust and browser.
Erlang refuses the whole script: `apply = (n Integer, f Function) -> …`'s param `f` is taken for
`capturesNamed`'s lambda `f`, and restores its capture from `Low`, unbound there. That's the bug the
other branch fixes (`isLambdaVar`, src/codegen/erlang/expressions.js). Once it lands: rebase, run
the test on every target (it's test-only), ready.
