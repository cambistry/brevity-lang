---
created: 2026-12-30
branch: t/fix-a-launched-call-on-a-coerced-actor-in-a-lambda-goes-out-on-the-wire
---
# Fix: a launched call on a coerced actor in a lambda goes out on the wire, and the same statement is refused in a handler

From the review of `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails` (2026-12-30). On `main`
(748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem: a launched call (`...`) written on a coercion, in a lambda, goes out on erlang and rust.

```brevity
Box = () -> *{
  k *Integer = 0
  @ping. = { k <- k + 10 }
  @k = { return k }
}
@bare = (an Anything) -> { return an }
@launch! = {
  b = Box()
  f! = () -> {
    w = @bare(b)
    (w as Box).ping()...
    return (w as Box).k()
  }
  return f!()
}
```

```
→ { id: '4', op: 'launch!', fr: 'c' }
js      ← { id: '4', re: 10, ty: 'Integer', to: 'c' }
erlang  ← { id: '3', op: 'ping.', fr: ':launch!:f!', to: null }
        ← { id: '4', re: 0, ty: 'Integer', to: 'c' }
rust    ← { id: '2', op: 'ping.', fr: ':launch!:f!', to: 'box/2' }
        ← { id: '4', re: 0, ty: 'Integer', to: 'c' }
```

Bound first (`x = w as Box; x.ping()...`), it replies 10 on every target.

Problem: the same two lines in a handler's body don't compile: `'( … )' is a value, and nothing uses it:
bind it, return it, or remove it`.

```brevity
@inHandler! = {
  b = Box()
  w = @bare(b)
  (w as Box).ping()...
  return (w as Box).k()
}
```

Expect: one rule for the statement, in a handler and a lambda alike: a launched call on a coercion is a
statement, run in process when the actor is this program's, so both reply 10 on every target. Which actor it
goes to is the front end's `to`.

Tests: a runtime test, every target, of each, beside `functions/reply_untyped_names.test.js`.
