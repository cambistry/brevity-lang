---
created: 2026-12-09
---
# Rust: a map of a named lambda inside an `if` doesn't build

Found reviewing `a-lambda-local-replying-a-call-of-several-values-on-an-instance`. On `main`, js
and erlang compile this; rust refuses it ("rust: a map's function has no value to map to",
`src/codegen/rust/expressions.js`, the `List.map` inliner):

```brevity
@f = (n Integer) -> {
  w = (x Integer) -> x + 1
  if n == 0 {
    ys List[Integer] = List.map([1, 2], &w)
    return ys
  }
  return [0]
}
```

The same map outside the `if` builds. Expected: `[2, 3]` for `n` 0, every target. Runtime test.
Related: `rust-a-map-s-braced-function-ending-in-return-doesn-t-build` (Exterminate).

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a map of a named lambda inside an if`
