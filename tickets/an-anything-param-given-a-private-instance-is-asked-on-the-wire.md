---
created: 2026-12-24
---
# Fix: an `Anything` param given a private instance is asked on the wire

From `a-typed-bind-of-a-held-actor-is-lowered-once`' review (2026-12-24); on `main` too.

Problem:

```brevity
One = () -> *{
  as Integer = () -> 1
}
anyInt = (v Anything) -> {
  w Integer = v
  return w + 1
}
@anyActor = { return anyInt(One()) }
```

js replies `re: 2`, which is right (since that ticket). Erlang wrongly posts
`{ op: { $as: 'Integer' }, fr: ':~anyInt', to: null }` and rust `{ …, to: 'one/2' }` out of the
actor, and neither replies. That ticket lowers `w Integer = v` to `AsExpr { ask: 'either' }` (asked
when the value is an actor at run time, else checked); its own `Anything` cases pass the instance
through a handler's `pass(x Anything)`, which works.

## Expect

- `anyActor` replies `2` on every target: the instance asked where it lives, not on the wire.
- The same through a lambda's `Anything` param and a class's function's.
- A runtime test on every target.

## Closed (2026-12-29)

Merged into `a-held-actor-isn-t-asked-for-the-type-wanted`.
