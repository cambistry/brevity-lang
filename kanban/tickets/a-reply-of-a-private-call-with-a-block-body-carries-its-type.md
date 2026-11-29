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
