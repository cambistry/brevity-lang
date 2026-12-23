---
created: 2026-12-23
---
# A local named function's type settles its writes

Found working `the-lowered-tree-names-each-function-value-s-arm`.

In the lowered tree a local named function's `ty` leaves its writes unsettled, an anonymous lambda's
doesn't:

```brevity
two = (k Integer) -> {
  g = (x Integer) -> x + k
  return List.map([1, 2], (y Integer) -> g(y) * 2)
}
```

`g`'s `Function` node is `(Integer) ~> (Integer)` (no `writes`), the anonymous one's
`(Integer) -> (Integer)` (`writes: false`). Its wire tag says `writes: false` (a reply of `&h`
replies `['%f', { args: ['Integer'], re: ['Integer'], writes: false }]`), so the tag is decided
elsewhere than the tree's type. The name says it (no `!` or `.`): src/typing.js `fnType` reads
`boundNames`, which the bind's own `Function` seems not to reach.

`__tests__/front/addresses/fn_arms.test.js` prints the `~>`: it changes with the fix.
