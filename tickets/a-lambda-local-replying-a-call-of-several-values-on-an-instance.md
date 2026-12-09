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

## Done

On `t/a-lambda-local-replying-a-call-of-several-values-on-an-instance` (c3793db8), made from
`fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error`'s branch
(3c2a1bd3): it extends that ticket's forward of an own call in a lambda (`as_check`).
- A lambda bound to a name forwards a sole reply of one call, as a function does: a call on an
  instance as well as an own call, written bare (`() -> b.pair()`, made a `return` of it) as well
  as returned (`src/as_check.js`). A lambda given in a slot (a map's) still gives one value:
  forwarding there broke rust's map inliner and sub-service calls.
- A function's shapes follow a forward of a call on an instance (`ownCallShapes`' `other`
  resolver, src/return_shapes.js; `call_types`' `callShape`), and a single slot of no known type
  isn't taken for one value (`oneValued`).
- Rust: an inlined lambda keeps a Tuple bind of a call on an actor whole
  (src/codegen/rust/statements.js); it took one value.
- Tests in `functions/forwarded_reply.test.js`, every target: two values braced and bare, one
  value. Full suite green on the branch (2026-12-09).

## Blocked (2026-12-09)

Waits on `fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error`
landing (in Review): a clear base dependency (this branch is made from its). Once it lands:
`git rebase --onto main 3c2a1bd3` in the worktree, then `review.mjs` with the full suite.
