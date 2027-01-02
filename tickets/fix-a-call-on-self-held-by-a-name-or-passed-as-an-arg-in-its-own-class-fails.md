---
created: 2026-12-30
branch: t/fix-a-call-on-self-held-by-a-name-or-passed-as-an-arg-in-its-own-class-fails
---
# Fix: a call on self held by a name or passed as an arg, in its own class, fails on js and erlang

From the review of `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` (2026-12-30). On `main`
(748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
Box = () -> *{
  @me = {
    s Box = self
    return s.get()
  }
  @go = { return peek(self) }
  @get = { return 7 }
}
peek = (b Box) -> b.get()
@named = { return Box().me() }
@passed = { return Box().go() }
```

```
→ { id: '1', op: 'named', fr: 'c' }
js, erlang  ← { id: '1', ex: { named: 'error' }, to: 'c' }
rust        ← { id: '1', re: 7, ty: 'Integer', to: 'c' }
→ { id: '2', op: 'passed', fr: 'c' }
js, erlang  ← { id: '2', ex: { passed: 'error' }, to: 'c' }
rust        ← { id: '2', re: 7, ty: 'Integer', to: 'c' }
```

Expect: both reply 7 on every target.

Tests: a runtime test, every target, beside `classes/public_class.test.js`.
