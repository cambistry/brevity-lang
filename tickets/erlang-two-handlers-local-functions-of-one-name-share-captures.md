---
created: 2026-12-08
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

- The bug was wider than recursion: a call by name from one local function to another found the
  last function's handler of that name, and restored its captures. A handler's body is generated
  after every function, with the last function's range of handlers still set.
- Each erlang lambda handler records the body it was made in (`scope`). Its body is generated in
  that scope (`genLambdaHandlerInner`, src/codegen/erlang/program.js): its own name is itself,
  another name is a local function of that body (`erlRestoreCaptures`,
  src/codegen/erlang/expressions.js), and only the captures the body holds are restored from it.
- Test: `__tests__/functions/lambda_bound_value.test.js`, "called by another local function,
  beside another function's of the same name", every target. The ticket's own recursive case
  needs rust's recursive local functions: `test-same-named-recursive-local-functions-in-two-functions-on-every-target`
  (To Do).
- Found: `rust-a-recursive-local-function-passed-by-reference-doesn-t-build` (To Do).
