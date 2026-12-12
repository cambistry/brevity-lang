---
created: 2026-12-09
---
# Rust: a local function called twice moves its argument

From the review of `rust-a-recursive-local-function-s-destructure-has-no-generation`.

```brevity
@twice = (n Integer) -> {
  g = (k Integer) : Integer -> k + 1
  a Integer = g(n)
  b Integer = g(n - 1)
  return a + b
}
@after = (n Integer) -> {
  f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
  a Integer = f(n)
  return a + n
}
```

Each, in a script of its own, fails cargo on rust, on `main` (d051ea69) and on that ticket's branch
alike: ``borrow of moved value: `n__1` ``. The body inlined at the typed bind takes the argument by
move (`let k: BigInt = n__1;`), and the handler's param is read again after. The recursive form called twice
(`a Integer = f(n)`, `b Integer = f(n - 1)`, `return a + b`) replies 30 for 4 on js and erlang.
`twice` and `after` were run on rust only: 9 and 28 for 4, worked by hand.

Want: an argument bound to an inlined body's param is not moved out of a name read again. Tests:
both functions, and the recursive one called twice, every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a local function called twice`
- `a recursive local function's param read after`
- `a recursive local function called twice`
