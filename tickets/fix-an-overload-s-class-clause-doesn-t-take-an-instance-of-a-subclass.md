---
created: 2026-12-30
branch: t/fix-an-overload-s-class-clause-doesn-t-take-an-instance-of-a-subclass
---
# Fix: an overload's class clause doesn't take an instance of a subclass

From the review of `fix-a-pipe-s-condition-clause-beside-a-send-to-an-instance-fails-as-it-runs`
(2026-12-30), which tags an instance by its maker's address (`:~D`). On `main` (748ed2e87) and
`t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
D = (n Integer) -> *{ @a = { return n } }
E = D ^ *{ @b = { return 2 } }
g = (y D) -> y.a()
g << (n Integer) -> n
@sub = {
  e = E(4)
  return g(e)
}
```

```
→ { id: '1', op: 'sub', fr: 'c' }
js      ← { id: '1', ex: { sub: 'error' }, to: 'c' }
erlang  ← { id: '1', ex: { sub: 'error' }, to: 'c' }
rust    ← { id: '1', re: null, ty: 'Integer', to: 'c' }
```

Expect: the `D` clause takes an `E`, as a `D` param does, and the call replies 4 on every target. Which
clause it is, the front end decides.

Tests: a runtime test, every target, in `functions/clauses_taking_an_instance.test.js`.
