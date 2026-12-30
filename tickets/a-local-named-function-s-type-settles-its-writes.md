---
created: 2026-12-23
---
# Fix: a local named function's type, and an instance's lambda replied out, leave `writes` unsettled

Found working `the-lowered-tree-names-each-function-value-s-arm`.

Problem: in the lowered tree a local named function's `ty` leaves its writes unsettled, an anonymous
lambda's doesn't:

```brevity
two = (k Integer) -> {
  g = (x Integer) -> x + k
  return List.map([1, 2], (y Integer) -> g(y) * 2)
}
```

`g`'s `Function` node is `(Integer) ~> (Integer)` (no `writes`), the anonymous one's `(Integer) ->
(Integer)` (`writes: false`). Its wire tag is right, `writes: false` (a reply of `&h` replies
`['%f', { args: ['Integer'], re: ['Integer'], writes: false }]`), so the tag is decided elsewhere
than the tree's type. The name says it (no `!` or `.`): src/typing.js `fnType` reads `boundNames`,
which the bind's own `Function` seems not to reach.

Expect: `g`'s `Function` node is `(Integer) -> (Integer)` (`writes: false`), as the anonymous one's
is.

`__tests__/front/addresses/fn_arms.test.js` prints the `~>` today: it changes with the fix.

## From `an-instance-s-own-lambda-replied-out-is-typed-without-writes` (merged 2026-12-29)

_Fix: an instance's own lambda, replied out of the file, is typed without `writes`_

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

### Expect

- `ownOut`'s `ty` is `['%f', { re: ['Integer'], writes: false }]`, as `back`'s is. Runtime test,
  every target.

## Merged from

- `an-instance-s-own-lambda-replied-out-is-typed-without-writes`

Each holds its own history. Title before the merge: _Fix: a local named function's type leaves its writes unsettled_.
