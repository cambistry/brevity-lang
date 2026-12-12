---
created: 2026-12-09
---
# Rust: a Text `if` of a literal beside a recursive call's concat doesn't build

From the review of `rust-a-recursive-local-function-s-destructure-has-no-generation`.

```brevity
@xs = (n Integer) -> {
  f = (k Integer) : Text -> if (k <= 0) "" else "x" + f(k - 1)
  r Text = f(n)
  return r
}
```

Js and erlang reply `"xxx"` for `xs(3)`. Rust fails cargo:

- `main` (d051ea69): `mismatched types`, the nested `fn f(k: BigInt) -> String` replying `""`, a
  `&str`.
- That ticket's branch: `` `if` and `else` have incompatible types ``, `""` a `&str` and
  `format!("{}{}", "x", …)` a `String`.

Not checked: whether a function that doesn't call itself fails the same way.

Want: both branches one Rust type. Test: the function above, every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a Text if of a literal beside a recursive call's concat`
