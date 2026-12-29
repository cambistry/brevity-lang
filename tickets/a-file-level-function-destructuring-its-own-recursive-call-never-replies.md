---
created: 2026-12-20
---
# Fix: A file-level function destructuring its own recursive call never replies on erlang and rust

Problem:

```brevity
span2 = (k Integer) -> {
  if k <= 1 { return (1, 1) }
  lo, hi = span2(k - 1)
  return (lo, hi + k)
}

@fileSpan = (n Integer) -> {
  x, y = span2(n)
  return (x, y)
}
```

js replies `[1, 10]` for 4, rightly. erlang gives no reply, even for `fileSpan(1)`; rust overflows
its stack at runtime. `main`. The local-function form is
`a-recursive-local-function-replying-several-values`.

Expect: `[1, 10]` on every target, tested.
