---
created: 2026-12-17
---
# Fix: a bare method on a Text local, and `>>` in an expression, give internal errors

Found by `documentation-prose-accuracy` (2026-12-17), confirmed on `main` (d3d4e758).

Problem:

```brevity
@go = {
  t Text = "hello"
  result Text = t.upper
  return :result
}
```

gives "No type for this DotAccessExpr" (`src/validate.js`), where `t.upper()` gives the clear
"'t.upper(…)': a Text has no method 'upper'".

```brevity
xs *List[Integer] = [1]
@go = {
  n Integer = 1 + (0 >> xs)
  return :n
}
```

gives "No type for this BinaryExpr", an internal error too.

## Expect

- Each refused with an error naming what's wrong, as the call form is; or, where the form is the
  language's, compiled. Check what else reaches "No type for this …".
- A compile-error test of each.
