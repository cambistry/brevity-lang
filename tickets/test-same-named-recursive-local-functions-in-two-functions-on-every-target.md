---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/test-same-named-recursive-local-functions-in-two-functions-on-every-target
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

## Done

Test-only. `__tests__/functions/inlined_bodies.test.js`, "recursive local functions of one name in
several functions: destructuring, capturing": `factNamed(4)` 48, `capturesNamed(4)` 72, and
`twoParams(4)` 24 beside them, in the describe's one script (so each `f` stands beside another
function's `f`, and beside `apply`'s param `f`).

### Probed

No code changes, so `main` and the branch run the same compiler: the test's three cases, run on
js, erlang, rust and browser on the branch (rebased on 165220cf9), all pass. On erlang, before
`rust-a-recursive-local-function-passed-by-reference-doesn-t-build` landed, the script was
refused (`apply`'s `f` taken for `capturesNamed`'s lambda); with it, it runs.

Not probed: the two reply-shape matrix rows by name (the matrix is transitional, and the test
covers both shapes).
