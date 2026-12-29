---
created: 2026-12-20
---
# Fix: A function value given by name to another file actor errors

Problem:

```brevity
\ model/s.bv
@f = (f () -> (Integer)) -> { return f() }
```

```brevity
\ model/m.bv
use S = "/model/s"

g5 = () -> 5
@h5 = () : Integer -> S.f(&g5)
@h5named = () : Integer -> S.f(f: &g5)
```

`h5` replies 5, rightly; `h5named` replies `ex: error` on js, erlang and rust (opre). js sends
`[[{f: "#<:~g5>"}], "f"]`.

Expect: 5, on every target, tested through opre as `__tests__/opre/callback`.

## Closed (2026-12-29)

Merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`.
