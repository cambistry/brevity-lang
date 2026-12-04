---
created: 2026-11-30
commit: https://github.com/cambistry/brevity-lang/commit/e56cf0841ea9b23c7400c82839a95b1284286f63
---
# A call to a local lambda should take the lambda's reply type

Found in `unannotated-call-arithmetic-in-a-return-differs-between`.

```brevity
@go = {
  g = (x Integer) -> x + 1
  return r: g(1) + 10
}
```

Today: refused, "Reply/return field 'r: ...' requires a type annotation". `g`'s body gives an
Integer, so `g(1) + 10` is one, but a call's type comes from src/call_types.js, which types calls
to the actor's own functions and not to a local lambda. The reply's type is unknown, and a public
function's reply must state it.

Want: a call to a local lambda whose reply type its body settles takes that type, so the reply
above needs no annotation. A value typed only `Function` (a `*Function` cell, a `Function` param)
still says nothing about its reply, and stays refused. Every target, with tests.
