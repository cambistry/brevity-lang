---
created: 2026-12-28
---
# A remote class's param read gives no type to an untyped bind

Found probing `several-values-take-the-spread-and-the-pipe-spreads-a-tuple`; `main` has it too.
In `__tests__/classes/layers_remote.test.js`'s child (a class `U = T ^ (k Integer) -> *{ super(n: k * 2) … }`,
`T` from `use`, its doc typing `n` as `re: ['Integer']`):

```brevity
@param = { u = @U(5); x = u.n(); return x }
```

is refused, "'x' needs a type: nothing gives its value one", where `x Integer = u.n()` compiles.
The doc types `n`'s reply: `u.n()` should carry it (every value is typed,
notes/every-name-is-typed-2026-12-08.md).
