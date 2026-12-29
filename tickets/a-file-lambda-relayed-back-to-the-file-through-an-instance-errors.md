---
created: 2026-12-21
---
# Fix: A file lambda relayed back to the file through an instance errors

Found probing `a-class-s-writing-lambda-given-to-the-file-s-function-errors` (2026-12-21). On
`main` (af01473c2) and that branch alike, js, erlang and rust.

Problem:

```brevity
look = (f () -> (Integer)) : Integer -> { return f() }
B = () -> *{ @relay = (f () -> (Integer)) : Integer -> look(&f) }
bb = B()
@fromFile = { return bb.relay(() -> 50) }
```

`fromFile` replies `ex: { fromFile: "error" }`; expect `50`. The same relay of an instance's lambda
(`aa.viaB()`, A's lambda through `bb.relay`) replies right, and so does one passed on to a second
instance (`cc.relay(&f)`): only the file's own value coming back to the file fails.

Expect: `50` on every target, a test beside
`__tests__/functions/class_fn_value_to_the_file.test.js`.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `fromFile` replies `50` on js, erlang and rust. The suite has no step for this shape.
