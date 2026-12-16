---
created: 2026-12-16
---
# An untyped empty overload has no type

Follow-up of `overloads-are-tuples-a-the-paren-syntax`. In a function body:

```brevity
@test = (k Integer) -> {
  x = ()                \ or x = Function()
  y Integer = x
  return y
}
```

compiles on every target: `x` holds no type, so the bind of it as an Integer goes unchecked. The
same with `Function()` on `main`. The empty overload is the empty tuple, `()`
(`notes/overloads-are-tuples-2026-12-15.md`); a bare `()` elsewhere is typed `()` and refused here
("Cannot bind 'y Integer' to a value that is ()"). Want: `x` typed as the empty overload, and the
bind refused. Bears on Stage B item 4, an overload value's type (`overloads-are-tuples-b-the-semantics`).
