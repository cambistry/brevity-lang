---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-rebind-of-another-type-compiles
---
# A rebind of another type compiles

Found on `a-bound-tuple-passed-to-a-shape-param-skips-the-check`. An untyped bind takes its value's
type, and a rebind keeps the type the name has (notes/untyped-binds-take-their-value-s-type-2026-12-02.md):
the name is then a typed bind of that type. A rebind to a value of another type isn't checked:

```brevity
@f = {
  a = 1
  a = "x"
  return a
}
@g = {
  o = (1, 2)
  o = (3, n: 4)
  return o
}
```

Both compile. `a Integer = 1` then `a = "x"` is the same case written out.

Want: a rebind is checked as a typed bind of the name's type is (`Cannot bind …`), on every target.
