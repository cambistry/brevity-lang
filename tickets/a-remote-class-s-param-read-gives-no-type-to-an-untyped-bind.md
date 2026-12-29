---
created: 2026-12-28
---
# Fix: a remote class's param read gives no type to an untyped bind

Found probing `several-values-take-the-spread-and-the-pipe-spreads-a-tuple`; `main` has it too.

Problem: in `__tests__/classes/layers_remote.test.js`'s child (a class
`U = T ^ (k Integer) -> *{ super(n: k * 2) … }`, `T` from `use`, its doc typing `n` as `re: ['Integer']`):

```brevity
@param = { u = @U(5); x = u.n(); return x }
```

is refused, "'x' needs a type: nothing gives its value one", where `x Integer = u.n()` compiles.

Expect: it compiles. The doc types `n`'s reply, and `u.n()` carries it (every value is typed,
notes/every-name-is-typed-2026-12-08.md).

## Closed (2026-12-29)

Merged into `a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read`.
