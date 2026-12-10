---
created: 2026-12-09
---
# Erlang: an untyped bind of an Anything param sends it `$as`

Found by `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09), which builds and runs each reply shape on every target and waits on this. On `main` 0488280b.

```brevity
@f = (an Anything) -> {
  v = an
  return v
}
@r = { return @f(1) }
```

Js replies `1`. Erlang sends `{ op: ['Anything', '$as'], to: 1 }`, as if `v = an` were an
`as` on an actor, and never replies; the same from a private function and a class's. Typed
(`v Anything = an`) it does the same. Bare (`return an`) it's right. A test on every target.
