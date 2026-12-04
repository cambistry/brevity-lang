---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/1f3ba2d6cca9731d6d267b933a92aa1d7d492a81
---
# Fix: a list literal binds to a scalar-typed local

Found in `a-subscript-works-inline-wherever-a-value-does`. On `main`, js, each compiles:

```brevity
@f = { x Text = ["k"]; return x }
@g = { x Integer = [1, 2]; return x }
```

A scalar literal is checked (`x Text = 3` is "Cannot bind 'x Text' to a value that is Integer"),
a list literal isn't. Want: the same error for a list literal (its type, `List[Text]`), and for a
list literal anywhere a typed slot takes it (a param, a field, a cell). Every target, with tests.
