---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-callback-s-reply-is-awaited-wherever-it-s-a-function-s-value
---
# A callback's reply is awaited wherever it's a function's value

From review of `tests-for-packed-reply-marks` (accepted 2026-12-08 with this follow-up). Starts
once `only-a-body-s-last-statement-is-its-value` has landed: it changes how a body's value is
found.

That ticket awaits a reference field's callback when it is a function's value, by marking the
handler's tail (`tailValues`, src/codegen/rust/expressions.js and src/codegen/erlang/expressions.js),
set where a handler's bare last line is generated. The same value written two other ways isn't
marked. Read in the generated rust (compiled, not run), 2026-12-08:

```brevity
type R(Integer, f: () -> (Integer))
@tail = (r R) -> { r.f() }              \ awaits the reply
@returned = (r R) -> { return r.f() }   \ sends, replies null
@guarded = (r R, n Integer) -> {        \ sends, replies null
  if n == 0 { return 0 }
  r.f()
}
```

Erlang marks the tail after a guard too (`makeFinalRet`, src/codegen/erlang/program.js); not
verified, and `return r.f()` not checked there. Both forms replied null before that ticket: gaps
left, not regressions.

Want: a callback that is a function's value is awaited however the value is written: the last
line, a `return`, the last line after guards, a branch of a tail `if`. One reading of "a
function's value" for the mark (the body-value reading the ticket above settles), not a mark per
generation path.

The value is a positional first param (`r R`), the normal pattern (the user, 2026-12-08): it is
what enables the automatic `!` and `set`. The probe above was read with it named (`r: R`), as the
one existing test writes it (`@field = (r: R) -> { r.f() }`, `packed_replies.test.js`): no test
calls a field's function on a positional param.

Tests, at runtime on every target, beside `__tests__/classes/packed_replies.test.js`'s "through a
reference field": `@returned` and `@guarded` above, and `@tail` as a positional twin of the
existing `@field`, which stays as the named form's one case.

## Done

- One reading of a function's value, marked on the AST once (`markFunctionValues`, src/type_infer.js,
  run last in validation); the targets' per-path `tailValues` are gone. Its last line (a call written
  as a statement too, unless the body is silent) is `'tail'`: the reply as it comes, a packed one
  unwrapped by each target's tail code. A `return`'s one value and each branch of a tail `if` are
  `'one'`: the call gives its one value itself (rust `BvObject::pack(…).one()`, erlang
  `bv_object_one`). A reference field's callback marked either way is awaited (rust
  `src/codegen/rust/expressions.js`, erlang `genRefFieldSend`).
- `packed_replies.test.js`, every target, through a field of a positional param: `@tail`,
  `@returned`, `@guarded`, and `@branched` (`if (n == 0) 0 else r.f()`). The named `@field` stays.
