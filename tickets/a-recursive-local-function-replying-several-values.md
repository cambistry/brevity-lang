---
created: 2026-12-08
---
# A recursive local function replying several values

Follow-up of `rust-a-recursive-local-function-s-destructure-has-no-generation`.

```brevity
@several = (n Integer) -> {
  span = (k Integer) -> {
    if k <= 1 { return (1, 1) }
    lo, hi = span(k - 1)
    return (lo, hi + k)
  }
  x, y = span(n)
  return (x, y)
}
```

Js replies `re: [1, 10]` for `several(4)`. Rust doesn't build (`cannot find value lo`, `hi`: the
destructure of the function's own call, after an early return, binds nothing). Erlang never
starts (the harness's 60 s wait for the actor's ready).

Want: it runs on rust and erlang as on js. Tests: the case above on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a recursive local function replying several values`
