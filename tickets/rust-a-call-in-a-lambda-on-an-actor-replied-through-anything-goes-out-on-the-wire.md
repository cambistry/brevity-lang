---
created: 2026-12-18
---
# Rust: a call in a lambda on an actor replied through anything goes out on the wire

Found probing `erlang-a-call-on-an-actor-replied-through-anything-goes-to-null` (2026-12-18). On
`main` 2bfac507.

```brevity
Box = *{ @get = { return 2 } }
@bare = (an Anything) -> { return an }
@lambda = {
  b = Box()
  f = () -> {
    w = @bare(b)
    return w.get()
  }
  return f()
}
```

Js and erlang reply `2`. Rust sends `{ op: 'get', to: 'box/1', fr: ':lambda:f' }` out: the lambda's
call on the value of anything holding our own instance isn't run here, as the same call in a
handler body is. A test on every target, beside `functions/reply_untyped_names.test.js`'s "a call
on an actor replied through anything reaches it".
