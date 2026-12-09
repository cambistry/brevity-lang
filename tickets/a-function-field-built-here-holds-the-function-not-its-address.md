---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-field-built-here-holds-the-function-not-its-address
---
# A function field built here holds the function, not its address

Found on `tests-for-packed-reply-marks`.

```brevity
type R(Integer, f: () -> (Integer))
own = { 5 }
@field = {
  r = R(0, f: &own)
  r.f()
}
```

js posts `{ op: [Function f], to: [Function f], from: ':field' }` instead of replying 5; erlang
and rust fail it too. `&own` in a type construction's arg stays a `FnRef` (src/validate.js
`lowerFnRefReplies` makes it an address only in a reply or a dependency call's arg), so the
field holds the function value, and `r.f()` sends to it as if it were an address. A field filled
by a caller's address works on every target (`__tests__/classes/packed_replies.test.js`,
"through a reference field").

Want: `&own` in a construction's arg (a type's, a class's) is the function's address
(`#<:~own>`), as in a reply, so `r.f()` loops back here. Tests: the case above on every target.

## Decisions

- This ticket covers a type's construction. A class's construction arg needs more than the
  address (the instance calls it from its own place): `an-own-function-as-a-class-s-construction-arg`.

## Done

- `src/validate.js` `lowerFnRefReplies`: `&own` in a type's construction arg, positional or named,
  is a `FnAddress`, wherever the construction is (a function's body, a cell's or a constant's
  value).
- `src/call_types.js`: a call through a function field is typed by the field's reply when the
  value is a cell, a constant or a bind of a construction too. Erlang replied `null` untyped
  without it.
- Tests in `__tests__/classes/packed_replies.test.js`: built in the handler, a constant, a cell,
  and the value replied with the address in its field.
- Found: `js-a-term-value-as-a-function-s-value-replies-its-in-memory-form` (Exterminate).
- `src/type_infer.js` `markFunctionValues`: a value used anywhere else (a reply's field, a
  call's arg, an operation's operand) is marked one value too, as a `return`'s is: a callback
  field's call there waits for its reply on every target (js awaits a marked one where the send is
  made). A bind's value isn't marked: each target's bind reads the reply as it comes.
- Rust: a typed bind and a destructure of a callback field's call loop back to a function of ours
  (`#<:~own>`) as the expression's path does, through one helper (`refCallbackReply`,
  `src/codegen/rust/statements.js`); both posted it outward.
- Rust: an own call as a function's value is its reply's `Value` however it's typed
  (`rustOwnCall`): since `no-type` typed it, `@go = (n Integer) -> { plus(n, 1) }` didn't build
  (`bv_bigint_to_value(&_impl_ret)` of a `Value`), on `main` too.
- Tests in `packed_replies.test.js`, every target: `return r.f()` and `return v: r.f()`, built here
  and of a constant; built here, a guard's return, a tail `if`'s branch, an arg, an operand, a
  typed bind, a typed destructure.
- Filed `a-destructure-of-a-function-field-s-call-takes-its-slots-types` (Exterminate): `:n = s.g()`
  takes no type from the field's function type; the test writes `:n Integer`.

## Sent back from review (2026-12-08)

The work stays on `t/a-function-field-built-here-holds-the-function-not-its-address` (origin):
resume there.

**Half the ticket.** `r.f()` comes back here as the function's whole value only. Probed at
runtime on js and erlang, the branch beside `main` (each compiles on js, erlang and rust on both):

```brevity
term R(Integer, f: () -> (Integer))
own = { 5 }
@builtReturn = {
  r = R(0, f: &own)
  return r.f()
}
@builtNamed = {
  r = R(0, f: &own)
  return v: r.f()
}
```

| Form | `main` | branch, js | branch, erlang |
|---|---|---|---|
| `r.f()` as the whole value (built here, aliased `r = lone`, typed `r R = …`, from a lambda, from a List) | posts to the function | `5` | `5` |
| `return r.f()` | posts to the function | `5` | `null` |
| `return v: r.f()` | posts to the function | `{ v: {} }` | `{ v: null }` |
| an instance's, `return v: k.one()` | `{ v: 3 }` | `{ v: 3 }` | `{ v: 3 }` |

js's `{}` looks like an unawaited promise. An instance's call is right in both forms, so the gap
is the field path's. The ticket's tests use the whole-value form only.

Also seen, not this ticket's to fix: inside a class's body,
`Inner = *{ @g = { r = R(0, f: &own); r.f() } }` fails as on `main` (js an error; erlang posts to
`~own` from `:~Inner:1:g`): the address resolves against the instance, not the file.

Before readying again:
1. `return r.f()` and `return v: r.f()` reply `5` and `{ v: 5 }`, `ty` `Integer`, on every target
   (erlang's `return` path; js's and erlang's named reply).
2. Runtime tests, every target, of both forms, with the value built here and with a constant.
3. The class-body case named on `an-own-function-as-a-class-s-construction-arg`, or filed at the
   top of To Do and named here.
4. Self-review: the call through a field in a guard, an `if` as a value, an arg of another call,
   and bound then replied.

Answered (2026-12-09): 1 and 2, every target, in `packed_replies.test.js`; 3 on
`an-own-function-as-a-class-s-construction-arg`; 4, a guard, an `if` as a value, an arg, an operand
and a bind, the same file.

## From review (2026-12-09)

Accepted. Left, filed as `a-callback-field-s-call-is-awaited-wherever-its-value-is-used` (To Do):
the call in an interpolation, as a List's element and inside a lambda.

