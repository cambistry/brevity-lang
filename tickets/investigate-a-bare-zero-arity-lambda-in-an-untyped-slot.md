---
created: 2026-11-06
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

## Blocked

Waits on `a-call-to-a-local-lambda-takes-its-reply-type` (next in Queued): probe 2 needs `f()`'s type,
and a call to a local lambda has none today.

Done (WIP on `t/investigate-a-bare-zero-arity-lambda-in-an-untyped-slot`, js green):
- `f as Function` / `f as () -> (…)` as a typed arg (`Object(fn: f as Function)`, the arg's
  `typeEnc`) is the `'f as Function' — the function itself is '&f'` error, in `src/bare_calls.js`.
- A type's construction checks every field's arg type, as a call checks its params
  (`src/validate.js`: constructions are tagged with their decl before `validateActor`, and
  `walkForCallChecks` runs `checkClauseTypes` on them). `Holder(fn: 3)` and `Holder(n: "x")` are
  errors now; they compiled before.

Next, after the blocker lands (`git rebase main`):
- A lowered bare call (`src/bare_calls.js` `asCall`) in an arg slot gets its result type in
  `argTypeOf` (validateBody): today `resultTypeEnc` is set only on operands, by
  `markCallResultTypes` (`src/call_types.js`), which runs after `validateActor`. Top-level
  `f = () -> 10; Holder(fn: f)` also compiles today for this reason.
- Add the `&f` hint to the mismatch when the arg is a lowered bare call.
- Tests in `__tests__/functions/zero_arity.test.js`: both probes, `Holder(fn: 3)`, a field type
  mismatch, and the typed-arg `as`. Sweep tests for a bare `f` meant as the function.
