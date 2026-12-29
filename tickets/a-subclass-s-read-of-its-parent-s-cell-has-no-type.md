---
created: 2026-12-29
---
# Fix: a subclass's read of its parent's cell has no type

Problem: in a subclass, a parent's cell read in an operation is untyped, though the parent types
it (`a Integer = 1`). On `main` fa0ef06b6, every target:

```brevity
K = () -> *{
  a Integer = 1
  @get = { return a }
}
Kc = K ^ () -> *{
  @more = { return a + 100 }
}
@go = {
  kc = Kc()
  return kc.get(), kc.more()
}
```

is refused: "Reply/return expression requires a type annotation — use 'expr as Type'". Bound
first (`m Integer = a + 100`, then `return m`), it compiles and replies `101`.

Expect: the subclass reads `a` as its parent types it; `go` replies `[1, 101]`, typed
`['Integer', 'Integer']`, on every target.
