---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-overload-s-clauses-from-one-site-share-their-captures
---
# Fix: an overload's clauses from one site share their captures

Follow-up of `closures-from-one-site-share-their-captures` (2026-12-20), which makes each
construction of a closure its own (its id in its address, its captures kept under it). An overload
written in a body isn't one of those closures: it's lowered to a hidden private function
(`~__clauses0`), and what its clauses capture to an actor cell (js `#b___clauses0_n`), one per site.

Problem: on `main` (165220cf9) and that branch alike, js, erlang and rust:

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

Expect: `callA` replies `11` and `callB` `21` on every target, a step in
`__tests__/functions/closures_per_construction.test.js`. The decision of the parent ticket applies
(2026-12-19, option 1): each construction its own, its id in its address.

## Blocked

Waits on `closures-from-one-site-share-their-captures` (in Review) landing: this one reuses its
per-construction capture store (js `#_capNew`/`#_caps`, erlang `bv_cap_new_`/`bv_cap_`, rust
`bv_cap_new`/`bv_cap`) and its id in the address.

Found so far (src/parser.js `settleClauseCalls`): an overload bound in a body and read as a value
(`&g`) is lifted with `capture` on, `liftOverload(fns, scope, false, true)`: what it reads goes in
actor cells (`__clauses0_n`), set where it's bound (`stores`), one set per site. Its value is a
function value of the actor's `~__clauses0` (js `#<:make!:@0:@0>`).

Next, once it lands: rebase on `main`; the bind's stores become one construction (its id in the
value's address), and the clauses' cell reads read the construction the call's address names, as a
lambda's captures do. The test is the step in the ticket's Expect, in
`__tests__/functions/closures_per_construction.test.js`.

## Closed (2026-12-29)

Merged into `two-function-values-share-an-address-or-have-none`.
