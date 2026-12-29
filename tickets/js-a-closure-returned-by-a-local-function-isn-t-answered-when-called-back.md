---
created: 2026-12-24
---
# Fix: js: a closure returned by a local function isn't answered when called back

From `a-closure-construction-is-one-node`' review (2026-12-24); on `main` too. Erlang and rust
are right since that ticket.

Problem:

```brevity
term H(fn: () -> (Integer))
L = () -> *{
  h *H = H(fn: () -> 0)
  @keep! = (f () -> (Integer)) -> { h <- H(fn: f) }
  @later = { return h.fn() }
}
la = L()
lb = L()
@nest! = (n Integer, slot Integer) -> {
  outer = (m Integer) -> {
    inner = () -> n + m
    return &inner
  }
  f = outer(n * 2)
  if (slot == 0) { la.keep!(f) } else { lb.keep!(f) }
}
@read = { return la.later(), lb.later() }
```

`nest!(1, 0)`, `nest!(2, 1)`, `read`: erlang and rust reply `re: [3, 6]`, which is right. On js
`la.later()` posts `{ fr: ':~L:1:later', op: '~_lambda_1', to: '~_lambda_1' }` out, and no reply
comes. A js entry point the construction node misses, as `classFn` was.

## Expect

- `read` replies `[3, 6]` on js, and on every target: the construction made in `outer`, reached
  at its own address.
- A runtime step in `__tests__/functions/closures_per_construction.test.js`.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `read` replies `[3, 6]` on js, erlang and rust. The suite has no step for this shape.
