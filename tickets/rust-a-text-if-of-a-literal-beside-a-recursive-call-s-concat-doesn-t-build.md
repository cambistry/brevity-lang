---
created: 2026-12-09
---
# Fix: Rust: a Text `if` of a literal beside a recursive call's concat doesn't build

From the review of `rust-a-recursive-local-function-s-destructure-has-no-generation`.

Problem:

```brevity
@xs = (n Integer) -> {
  f = (k Integer) : Text -> if (k <= 0) "" else "x" + f(k - 1)
  r Text = f(n)
  return r
}
```

Js and erlang rightly reply `"xxx"` for `xs(3)`. Rust fails cargo:

- `main` (d051ea69): `mismatched types`, the nested `fn f(k: BigInt) -> String` replying `""`, a
  `&str`.
- That ticket's branch: `` `if` and `else` have incompatible types ``, `""` a `&str` and
  `format!("{}{}", "x", …)` a `String`.

Not checked: whether a function that doesn't call itself fails the same way.

Expect: rust builds it and replies `"xxx"` too, both branches one Rust type. Test: the function
above, every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a Text if of a literal beside a recursive call's concat`

## Done (2026-12-31)

Rust builds the program on `main` (ff750b37c), as do js and erlang, so the fix had already landed; this
child's commit on `t/the-targets-agree` (3a9e71288) is its test. `__tests__/types/reply_programs.test.js`
gains `@xs`, the program above, beside the recursive local functions there: `{ xs: 3 }` replies `'xxx'`,
ty `'Text'`, on every target. The "not checked" case, the same function not calling itself
(`if (k <= 0) "" else "y" + "z"`), replies `"yz"` on all three.

### Probed

| What | js | erlang | rust |
|---|---|---|---|
| the ticket's function, `f(3)` | `"xxx"` Text | `"xxx"` Text | `"xxx"` Text |
| not recursive, `g(1)` | `"yz"` | `"yz"` | `"yz"` |
| `reply_programs.test.js`, js erlang rust browser | 44 passed | | |
