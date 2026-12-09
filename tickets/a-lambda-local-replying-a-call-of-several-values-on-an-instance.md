---
created: 2026-12-09
---
# A lambda local replying a call of several values on an instance

Found by `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target`, which it blocks. On
`main`:

```brevity
Box = *{ @pair = { return 1, 2 } }
b = Box()
@f = {
  w = () -> b.pair()            \ braced too: w = () -> { return b.pair() }
  return w()
}
```

js and erlang: "internal: a reply's value reached … codegen with no type"; rust compiles. A
valid program reaching codegen's internal error. Expected, as for an own call
(`p = () -> { return pair() }`, forwarded_reply.test.js): `w()` replies `[1, 2]`, `ty:
['Integer', 'Integer']`, every target.

Tried (reverted on the matrix branch): letting `as_check`'s `bindActorCalls` lower a lambda's sole
reply of a call on an instance (it skips lambdas), and giving `ownCallShapes`
(src/return_shapes.js) a resolver for a forwarded call on an instance (`call_types`' `callShape`).
The caller's tags came out right, but the values didn't: js replied `[{}]`, erlang `[null]`, rust
"'r': the destructure got 2 values for 1", and the lowering broke rust's one-value case
(`w = () -> { return b.get() }` replied `[]`). Each target's lambda handler needs to hand a
forwarded instance reply back whole.

Tests: runtime, every target, braced and not, of two values and of one.
