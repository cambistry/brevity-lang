---
created: 2026-12-27
---
# Fix: A field set's value is not checked against the field's type

Found reviewing `fix-setting-an-element-s-inner-html-fails`.

Problem: `obj.field <- v` compiles whatever `v`'s type, on `main` too:

```brevity
use :div = HTML
a = <div></div>
f! = () -> { a.inner_html <- 5 }
```

```brevity
Box = () -> *{
  n *Integer = 0
}
b = Box()
b.n <- "x"
```

Both compile (js).

Expect: a compile error, as for a cell's own write (`n <- "x"`): the value must fit the field's
declared type (the class's cell, or the service document's settable field, `:inner_html Text`).
Every slot is typed (notes/every-name-is-typed-2026-12-08.md).

Other targets not probed.

## Closed (2026-12-29)

Merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`.
