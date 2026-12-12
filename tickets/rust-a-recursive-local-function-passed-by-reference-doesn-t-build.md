---
created: 2026-12-08
---
# Rust: a recursive local function passed by reference doesn't build

Follow-up of `rust-a-recursive-local-function-s-destructure-has-no-generation`, found probing on
`erlang-two-handlers-local-functions-of-one-name-share-captures`.

```brevity
apply = (g Function, n Integer) -> {
  r Integer = g(n)
  return r
}
@two = (n Integer) -> {
  high Integer = 5
  f = (k Integer) : Integer -> if (k <= 1) high else k * f(k - 1)
  r Integer = apply(&f, n)
  return r
}
```

Js and erlang reply 120 for `two(4)`. Rust fails cargo (`mismatched types`), on `main` and on the
recursive-function branch alike; on `main` also `can't capture dynamic environment in a fn item`,
which that branch removes.

Want: it runs on rust. Tests: the case above on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a recursive local function passed by reference`
