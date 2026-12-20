---
created: 2026-12-20
---
# An overload's clauses from one site share their captures

Follow-up of `closures-from-one-site-share-their-captures` (2026-12-20), which makes each
construction of a closure its own (its id in its address, its captures kept under it). An
overload written in a body isn't one of those closures: it's lowered to a hidden private
function (`~__clauses0`), and what its clauses capture to an actor cell (js
`#b___clauses0_n`), one per site. On `main` (165220cf9) and that branch alike, js, erlang and rust:

```brevity
term H(fn: (Integer) -> (Integer))
L = () -> *{
  h *H = H(fn: (x Integer) -> 0)
  @keep! = (f (Integer) -> (Integer)) -> { h <- H(fn: f) }
  @later = { return h.fn(1) }
}
la = L()
lb = L()
@make! = (n Integer, slot Integer) -> {
  g = (x Integer) -> x + n
  g << (t Text) -> n
  if (slot == 0) { la.keep!(&g) } else { lb.keep!(&g) }
}
@callA = { return la.later() }
@callB = { return lb.later() }
```

`make!(10, 0)`, `make!(20, 1)`, then `callA` replies `21`: `la`'s overload reads the second
construction's `n`.

Want: `callA` `11` and `callB` `21` on every target, a step in
`__tests__/functions/closures_per_construction.test.js`. The decision of the parent ticket
applies (2026-12-19, option 1): each construction its own, its id in its address.
