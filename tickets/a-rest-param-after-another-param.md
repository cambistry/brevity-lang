---
created: 2026-12-09
---
# A rest param after another param

Found working `a-rest-param-replied-whole` (2026-12-09). On `main` 0488280b.

```brevity
@guarded = (n Integer, ...xs) -> {
  if n > 0 { return xs }
  return 0
}
```

sent `[[1, 'x'], 'guarded']`: js replies `ex: error`; erlang and rust reply `[1, 'x']`, the args
whole (a handler's rest takes the args whole: `BvObject::args(&payload, …)`, erlang's
`{Xs_pos, Xs_named}`), `n` among them. Open: what a rest after another param holds (the args
whole, or those after the params before it), then the three made to agree, with a test.
