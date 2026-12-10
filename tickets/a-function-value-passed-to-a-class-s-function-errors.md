---
created: 2026-12-09
---
# A function value passed to a class's function errors

Found by `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09), which builds and runs each reply shape on every target and waits on this. On `main` 0488280b.

```brevity
K = *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
@r = { return k.f(() -> 1) }
```

`r` replies `ex: { r: 'error' }` on js and erlang (rust's build fails for other reasons, so
unknown there); it should reply `1`. The same function as the actor's own (`@f` or `f`, called
`@f(() -> 1)`) replies `1` everywhere. Each form of the reply (bare, named, the whole value, bound,
typed) fails alike. A test on every target.
