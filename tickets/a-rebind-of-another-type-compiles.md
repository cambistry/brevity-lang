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

## Scope, consolidated (2026-12-08)

The user: one ticket for the rebind question; the cell question is
`a-name-bound-twice-in-one-block-is-an-error` (landed a9dff8be).

- **Out:** the branch's cell rule (`checkCellNames`, its tests in `ref.test.js`, the board's
  rename): the landed cell ticket owns it, and settles the `init_order.test.js` conflict that
  turned this ticket's first landing red.
- **In:** a destructure is a bind like any other. Its typed items are checked as their own binds
  are (from `a-typed-destructure-item-doesn-t-check-its-value`, folded in), its names take their
  values' types, and a destructure binding a name again is a rebind of it.
- **In:** a first bind from a call gives the name its reply's type (`a = g()` then `a = 1`).
- **In:** a rebind's change of type needs a new name: the message offers that, not `as T`.

Not here: `notes/every-name-is-typed-2026-12-08.md` and `investigate-every-name-is-typed`, the
wider question of names with no type.
