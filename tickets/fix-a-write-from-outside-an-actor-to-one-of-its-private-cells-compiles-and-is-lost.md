---
created: 2026-12-30
branch: t/fix-a-write-from-outside-an-actor-to-one-of-its-private-cells-compiles-and-is-lost
---
# Fix: a write from outside an actor to one of its private cells compiles and is lost

From the review of `a-set-on-a-held-actor-or-an-outer-cell-is-lost` (2026-12-30): the second half of its
Expect 2, not built. The same on `main` (748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held`.

Problem: `v` is private to `Box`, and the file writes it.

```brevity
Box = (s Integer) -> *{
  v *Integer = s
  @v = { return v }
}
x = Box(0)
@out! = {
  x.v <- 5
  return x.v()
}
```

```
→ { id: '1', op: 'out!', fr: 'c' }
js      ← { id: '1', re: 0, ty: 'Integer', to: 'c' }     the write dropped
erlang  ← { id: '1', ex: { 'out!': 'error' }, to: 'c' }
rust    ← { id: '1', re: 0, ty: 'Integer', to: 'c' }     the write dropped
```

A public cell (`@w *Integer`, `p.w <- 5`) is right on every target.

Expect: code outside an actor writes only its public `@` cells; `x.v <- 5` is a compile error where it is
written, naming the cell as private to `Box`.

Tests: a `front` test of the refusal; the public cell's write stays a runtime test, every target.
