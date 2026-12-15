---
created: 2026-12-15
---
# A rest param after another param doesn't build on erlang

A regression, found rechecking `a-rest-param-after-another-param` on `main` (7be6f761),
2026-12-15. Erlang replied before; now erlc refuses the module ("variable 'S_pos' is unbound",
"variable 'Xs' is unbound"). js replies `ex error` and rust `ex unhandled`, that ticket's own bug.

```brevity
@guarded = (n Integer, ...xs) -> {
  if n > 0 { return xs }
  return 0
}
```

Want: it builds on erlang again, and replies as `a-rest-param-after-another-param` wants once that
is done. Likely changed by the one typing pass (0921876c). A runtime test on every target.
