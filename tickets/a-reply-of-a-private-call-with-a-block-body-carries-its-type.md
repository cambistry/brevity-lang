---
created: 2026-11-28
---
# A reply of a private call with a block body should carry its type

Probed 2026-11-28, js:

```brevity
type Point(Integer, Integer)
first = (p Point) -> {
  x Integer = 5
  x
}
@go = () -> first(Point(5, 6))
```

replies `{ re: [5] }`, with no `ty`. The function's one reply is an Integer, so `@go`'s reply
should be typed: `ty: ['Integer']`, as `@go = { x Integer = first(Point(5, 6)); return x }`
gives.

Found while writing `__tests__/types/type_value_reads.test.js`, whose `param` case binds the call
first to avoid this.

## Done (2026-11-29)

Fixed by `file-of-c-binds-a-typed-address`: a braced body's tail value types its function
(`withTailReply`, `src/return_shapes.js`), so the call's reply is tagged. The `param` case in
`__tests__/types/type_value_reads.test.js` replies the call directly (`@param = () -> first(…)`),
as it couldn't before; it passes on js, erlang and rust.
