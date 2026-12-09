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
