---
created: 2026-11-06
commit: https://github.com/cambistry/brevity-lang/commit/3c24e0fa17b4f997b2d5bfddcc490324ad0d6d3c
---
# Fix: a function-typed slot takes a bare zero-arity function's result

## Decision (2026-11-30)

A bare name of a function is a call, everywhere: no exception for lambda locals, and nothing
to flag in an untyped slot. `f = { x }; Object(fn: f)` stores the call's result, and that's
what it says. Code that means the function writes `&f`, or states the type, and the type is
what catches the mistake at compile time.

## Problem

The type doesn't catch it today. Probed 2026-11-30, js; each compiles:

```brevity
@go = {
  x Integer = 10
  f = { x }
  s Object = Object(fn: f as Function)   // the result, labelled a Function
  return 1
}
```

```brevity
type Holder(fn: () -> (Integer))
@go = {
  x Integer = 10
  f = { x }
  h Holder = Holder(fn: f)               // an Integer into a function-typed field
  return 1
}
```

The earlier write-up of this ticket listed both as caught ("A slot typed Function or
`(…) -> (…)`: use &f"; "`f as Function`: the function itself is '&f'"). They are caught for a
function that takes args, not for a zero-arity local.

Want: a bare zero-arity function whose result goes where a function type is stated is a compile
error naming `&f`: a field or param typed `Function` or `(…) -> (…)`, and `f as Function`. The
result's type is known (here Integer), so this is an ordinary type mismatch with a hint.

Also: look through the tests for a bare `f` meant as the function, as
`__tests__/core_types/structure.test.js` was (now `&f`), and fix any to `&f` or a stated type.

Done when both probes are compile errors on every target, with tests in
`__tests__/functions/zero_arity.test.js`.

Also checked: a type's construction checked no field's type at all (`Holder(n: "x")` compiled).
It checks each as a call checks its params, which catches the bare name's reply in a
function-typed field. A Function-typed param's bare `f` was caught already by the parser
("use &f to pass by reference").
