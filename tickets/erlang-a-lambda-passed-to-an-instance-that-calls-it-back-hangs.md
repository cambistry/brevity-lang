---
created: 2026-12-09
---
# Erlang: a lambda passed to an instance that calls it back hangs

Found reviewing `a-function-value-passed-to-a-class-s-function-errors` (2026-12-09), on its branch
(462e438c).

```brevity
K = *{
  @base = { return 100 }
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
@callback = { return k.f(() -> k.base()) }
```

Js and rust reply `100`. Erlang never replies: `k`'s `@f` calls the lambda up at the file actor
(`bv_up_send_`) and waits in a `receive` for its reply; the lambda calls `k.base()`, which `k`,
blocked in that `receive`, never handles. On `main` the shape replies `ex: error` (the lambda's
address wasn't translated at all).

Want: `100` on every target. While an instance waits on a call it sent up, a call to it is
answered, as the file actor answers an instance's call while waiting on it.

Done when: the shape replies `100` on every target, with a runtime test.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a lambda passed to an instance that calls it back`
