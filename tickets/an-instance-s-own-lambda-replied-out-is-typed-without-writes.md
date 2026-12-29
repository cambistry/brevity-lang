---
created: 2026-12-22
---
# Fix: an instance's own lambda, replied out of the file, is typed without `writes`

Found probing `an-inner-actor-names-the-actor-around-it-by-its-root-path` (2026-12-22); the same on
`main` (af01473c2), on js, erlang and rust.

Problem:

```brevity
Box = () -> *{
  @mine = { return () -> 9 }
  @hand = (f () -> (Integer)) -> { return f }
}
@ownOut = {
  b = Box()
  return b.mine()
}
@back = {
  b = Box()
  return b.hand(() -> 7)
}
```

- `ownOut` replies `re: '#<:~Box:1:mine:@0>', ty: ['%f', { re: ['Integer'] }]`: wrong, no `writes`.
- `back` replies `re: '#<:back:@0>', ty: ['%f', { re: ['Integer'], writes: false }]`: right.

A function value's form says whether it writes; the instance's own lambda's leaves it out.

## Expect

- `ownOut`'s `ty` is `['%f', { re: ['Integer'], writes: false }]`, as `back`'s is. Runtime test,
  every target.
