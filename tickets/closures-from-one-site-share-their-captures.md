---
created: 2026-12-18
---
# Closures from one site share their captures

Found discussing `an-overload-that-reads-its-function-s-names-is-no-value` (2026-12-18). On
`main` (2bfac507), js, erlang and rust alike.

```brevity
term H(fn: () -> (Integer))
L = *{
  h *H = H(fn: () -> 0)
  @keep! = (f () -> (Integer)) -> { h <- H(fn: f) }
  @later = { return h.fn() }
}
la = L()
lb = L()
@make! = (n Integer, slot Integer) -> {
  g = () -> n
  if (slot == 0) { la.keep!(&g) } else { lb.keep!(&g) }
}
@callA = { return la.later() }
@callB = { return lb.later() }
```

`make!(1, 0)`, `callA` replies `1`; then `make!(2, 1)`, and `callA` replies `2`: the closure `la`
holds reads the second construction's `n`. Every closure a lambda site makes is one address
(`#<:make!:g>`) and one capture slot per name on the actor (`_cap__lambda_0_n`), which each
construction overwrites. The layout is `notes/session-2026-03-20.md`'s ("captured values = entries
in `self.state` under deterministic keys"), chosen so actor state serializes; that closures share
their captures follows from it and no note decides it.

Want: each construction a closure of its own, its captures its own, on every target; a runtime
test (the shape above: `callA` `1` after both constructions).

## Decision

2026-12-19, with the user: option 1, captures stay home, one set per construction, its id in
the closure's address (`#<:make!:g:7>`). When a construction's captures are dropped is a follow-up.

## Options considered

1. Captures stay home, one set per construction: each construction an id in its address
   (`#<:make!:g:7>`), its captures kept under it. Captured values never leave the actor, and state
   serializes as now; the sets accumulate, so this needs a lifetime: when a construction's
   captures are dropped. Leaning this.
2. Captures travel in the value: a closure is its address and its captured values, sent with
   its args. Nothing accumulates; whoever holds the closure holds what it captured (a private
   value crossing to another actor), and a function value's wire form changes.

An overload in parens that reads its function's names captures by the same means
(`an-overload-that-reads-its-function-s-names-is-no-value`, decision A): fixed here, fixed for
both.
