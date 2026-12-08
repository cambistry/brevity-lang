---
created: 2026-12-08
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
