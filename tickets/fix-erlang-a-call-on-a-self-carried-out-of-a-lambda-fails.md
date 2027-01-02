---
created: 2026-12-30
branch: t/fix-erlang-a-call-on-a-self-carried-out-of-a-lambda-fails
---
# Fix: erlang: a call on a self carried out of a lambda in a class's function fails

From the review of `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` (2026-12-30). On `main`
(748ed2e87) it was refused at compile (`'a' is Actor`); on `t/a-held-actor-is-reached-wherever-it-is-held` it
compiles, and erlang fails as it runs. The coerced form (`(a as Box).get()`) failed on erlang on `main`.

Problem:

```brevity
Box = () -> *{
  @pair = {
    g = () -> (self, 5)
    return ...g()
  }
  @get = { return 7 }
}
@viaLambda = {
  b = Box()
  (a, k) = b.pair()
  v Integer = a.get()
  return v + k
}
```

```
→ { id: '1', op: 'viaLambda', fr: 'c' }
js      ← { id: '1', re: 12, ty: 'Integer', to: 'c' }
erlang  ← { id: '1', ex: { viaLambda: 'error' }, to: 'c' }
rust    ← { id: '1', re: 12, ty: 'Integer', to: 'c' }
```

Expect: erlang replies 12.

Tests: a runtime test, every target, beside `classes/public_class.test.js`'s `@localPair`.
