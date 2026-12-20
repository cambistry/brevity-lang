---
created: 2026-12-19
---
# Rust: a constructor param's instance read in a class's lambda, replied by `return g()`, replies bracketed

Follow-up of `erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null`
(accepted 2026-12-19), which tests the two cases apart. Together, on rust, on `main` too:

```brevity
Box = *(start Integer) -> {
  @n *Integer = start
  @get = { @n }
}
K = *(b Box, m Integer) -> {
  @cellL = {
    g = () -> { return b.n }
    return g()
  }
}
k = K(Box(2), 3)
@a = { return k.cellL() }
```

js and erlang `re: 2, ty: 'Integer'`; rust `re: [2], ty: 'Integer'` (a reply collapses). `b.get()`
in the lambda the same. The lambda's tail `g()` (no `return`) and `x Integer = g()` reply `2`.

## Want

- `re: 2` on rust, with a runtime test on every target, `b.n` and `b.get()`.
