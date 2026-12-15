---
created: 2026-12-15
---
# A positional destructure of a mixed reply binds the whole tuple

A regression, found rechecking `a-positional-destructure-of-an-instance-s-mixed-reply` on `main`
(7be6f761), 2026-12-15. That ticket's erlang and rust error ("takes one positional value, and got
2") is gone, but the destructure now binds the whole tuple, on every target, js included, and for
an own function too (`(n) = own()`), while its type says Integer:

```brevity
Box = *(n Integer) -> {
  @mixed = () -> { return n, label: "box" }
}
@sole = {
  b = Box(1)
  (n) = b.mixed()
  return :n
}
```

| | js | erlang | rust |
|---|---|---|---|
| reply | `re {n: [1, {label: 'box'}]}, ty {n: 'Integer'}` | the same | `re` the same, `ty {n: ['Integer', 'Tuple']}` |

Wanted: `re {n: 1}, ty {n: 'Integer'}`. A `ty` of Integer over a tuple `re` breaks
notes/every-name-is-typed-2026-12-08.md. Runtime tests on every target, instance and own function;
`a-positional-destructure-of-an-instance-s-mixed-reply` is then done by the same fix.
