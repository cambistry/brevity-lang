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

## Blocked (2026-12-09)

Waits on `a-callback-s-reply-is-awaited-wherever-it-s-a-function-s-value` landing (in Review): a
clear base dependency. Its function-value marks (`markFunctionValues`, `isFunctionValue`,
`isOneValue`) are what make a callback field's call await its reply in a `return`, a guard and a
tail `if`'s branch; this branch's `&own` address is what fills the field here. Merged together in
a scratch branch (2026-12-09), `return r.f()` and `return k.f()` reply `5` on js, erlang and rust.

Probed on this branch (rebased onto `main` b077a0c0), `r = R(0, f: &own)`:

| Form | js | erlang | rust | after the callback ticket |
|---|---|---|---|---|
| `r.f()` the whole value | 5 | 5 | 5 | 5 |
| `return r.f()` (built, constant) | 5 | null | null | 5 everywhere |
| `if n == 0 { return r.f() }` | 5 | null | null | covered (a guard's return) |
| `if (n == 0) r.f() else 0` | 5 | null | null | covered (a branch) |
| `return v: r.f()` (built, constant) | `{ v: {} }` | `{ v: null }` | `{ v: null }` | still wrong |
| `add(r.f(), 1)` | 6 | ex error | ex "as Integer: got null" | still wrong |
| `x Integer = r.f(); return x` | 5 | 5 | posts `~own` outward to `:~own` | rust's bind path |

Done here: point 3 (the class-body case is named, with its probe, on
`an-own-function-as-a-class-s-construction-arg`). Next, once the callback ticket lands: rebase;
await a callback field's call wherever its value is used, not only as the function's value (a
named field, an arg or operand: rust `src/codegen/rust/expressions.js` and erlang
`genRefFieldSend` take `isFunctionValue` today; js's named field leaves the promise unawaited);
rust's typed bind of the call loops back here as the tail does; runtime tests, every target, of
`return r.f()` and `return v: r.f()` with the value built here and a constant (point 2), and the
probes above (point 4).
