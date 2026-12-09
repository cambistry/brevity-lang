---
created: 2026-12-09
---
# An instance's function relays a callback's reply

From the review of `a-callback-s-reply-is-awaited-wherever-it-s-a-function-s-value` (accepted
2026-12-09 with this follow-up).

```brevity
term R(Integer, f: () -> (Integer))
Holder = *{
  @call = (r R) -> { return r.f() }
}
@viaClass = (r R) -> {
  h = Holder()
  h.call(r)
}
```

Sent `{ op: [[[0, { f: '#<caller:cb>' }]], 'viaClass'], ty: [[':R']], from: 'caller' }`, every
target posts `op: 'cb'` to `caller:cb`. Rust then replies `re: [5]` to `caller` once the callback
answers 5. Js and erlang reply nothing: the callback's reply doesn't come back through the
instance's function to `@viaClass`. On `main` before that ticket, erlang didn't post the callback.

Want: `re: [5]`, `ty: ['Integer']` to `caller` on every target. Tests: beside
`packed_replies.test.js`'s "through a reference field of a positional param", every target.
