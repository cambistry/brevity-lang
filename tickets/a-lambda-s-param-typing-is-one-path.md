---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-s-param-typing-is-one-path
---
# A lambda's param typing is one path, and runs

From review of `a-lambda-s-param-takes-its-type-from-where-it-s-passed` (accepted 2026-12-08 with
this follow-up). Starts once that ticket has landed.

That ticket types a lambda's params from where it's passed in two places in `src/validate.js`:
`typeLambdaParams` (after every call is typed) and additions to `typeSlotLambdas` (while bodies
are validated). Each has its own reading of a signature's slots (`slotsOf` / `entrySlots`), its
own matching of a param to a slot (`slotFor`), its own callee params (`paramsOf`) and its own
reply shapes (`subSlots` / `replySlots`).

Want:
- **One set of helpers** for both, or one pass, so the two can't drift.
- **Argument places counted alike.** `typeLambdaParams` counts positional args only;
  `typeSlotLambdas` takes a lambda's param by its index among all args (`params?.[i]`), so a
  named arg ahead of the lambda matches the wrong param. A test of that shape (`f(k: 1, (x) -> …)`).
- **`run.actor`** (set in `validateActor`, read by `typeSlotLambdas`) is never cleared: a call
  outside `validateActor` sees the last actor validated. Scope it to `validateActor`, or pass the
  actor in.
- **Runtime tests, every target:** a param typed where it's passed, read by codegen: a `sub`
  handler's (typed by its function's reply) and a function-typed arg's, each replying its value
  with its `ty`. The ticket's tests are compile-only.

Before `no-type-is-a-compile-error-everywhere`: that one drops the fallbacks these params relied on.

## Also (from review of `a-destructure-s-names-take-their-reply-slots-types`, 2026-12-08)

`destructureSlots` (src/validate.js) has a third copy of the class-method lookup (supertype
walk, appended constructor clauses), beside `valueTypeOf` and `typeLambdaParams`' `subSlots`,
and reads the AST from `run.ast`. The same shared helpers.

## Done

- One set of helpers for `typeLambdaParams` and `typeSlotLambdas` (src/validate.js): `entrySlots`,
  `slotFor`, `calleeParams`, `argsToParams`, `oneReplyShape`, `replySlotsOf`. Args are matched to
  params by `argsToParams` in both: a positional one by its place among the positionals.
- `run.actor` is set only while `validateActor` runs (`validateOneActor` inside a `try`).
- Runtime tests on every target (`lambda_param_inference.test.js`, "where it is passed, run"): a
  `sub` handler's param by its function's reply, a lambda's by a function-typed param, and a named
  arg ahead of two lambdas (`pick(k: 4, (x) -> …, (s) -> …)`).
- They found rust's inliner of a call with a lambda arg reading the caller's SSA names for the
  callee's params, moving a name it was passed, and binding a string literal to a `String`
  param: fixed (src/codegen/rust/statements.js).
- `destructureSlots` (landed meanwhile) reads the same helpers, and one class-method lookup
  (`classMethods`: clauses, supertypes) serves it and `typeLambdaParams`' `sub` of an instance's
  method; it takes the AST from its context, not `run.ast`.
- The tests write the binds' types (`r Integer = apply(…)`): an untyped one is refused,
  `a-call-through-a-function-typed-name-types-its-bind` (To Do).
