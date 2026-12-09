---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-two-handlers-local-functions-of-one-name-share-captures
---
# Erlang: two handlers' local functions of one name share captures

Found on `rust-a-recursive-local-function-s-destructure-has-no-generation`.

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

Erlang doesn't compile it: `variable 'Low' is unbound`. `@fact`'s call of its `f` stores the
capture of `@captures`'s `f` (`put('_cap__lambda_2_low', Low)`), a name `@fact` doesn't bind: a
local function's captures are found by its name alone, across handlers. Named `g` in `@captures`,
both run. Js and rust run it as written.

Want: a local function's captures are its own handler's. Tests: the case above on every target.

## Done

An earlier Done section here described a fix that never reached a branch (none on origin, nothing
on `main`); redone on `t/erlang-two-handlers-local-functions-of-one-name-share-captures`.

- The bug was wider than recursion: a call by name from one local function to another found the
  last function's handler of that name, and restored its captures. A handler's lambdas are
  generated after every function.
- Each erlang lambda handler records the body it was made in (`scope`, set in `genLocals`,
  src/codegen/erlang/statements.js, and for a lambda passed as an arg, src/codegen/erlang/types.js).
  Its body is generated in that scope (`genLambdaHandlerInner`, src/codegen/erlang/program.js): a
  call by name is the local function of the body being generated, else of the body the lambda was
  made in (`erlRestoreCaptures`, src/codegen/erlang/expressions.js). A sibling's captures are
  restored only where this lambda holds them; the rest are as its bind put them.
- Test: `__tests__/functions/lambda_bound_value.test.js`, "beside another function's of the same
  name": a recursive local function, and one called by another local function, beside another
  handler's function of the same name that captures; every target. Without the fix erlang doesn't
  compile it (`Add` unbound).
- The ticket's own case (a recursive local function with a capture) needs rust's recursive local
  functions (`rust-a-recursive-local-function-s-destructure-has-no-generation`, in Review):
  `test-same-named-recursive-local-functions-in-two-functions-on-every-target` (To Do).
