---
created: 2026-12-29
---
# Fix: an actor built through a coerced class, or a singleton held as anything, is sent to wrong

Found working `a-reply-held-whole-is-typed-by-what-its-source-says` (2026-12-29), on
`t/every-name-and-call-has-its-type`. Akin to `erlang-a-call-on-or-in-an-instance-fails-in-three-places`
(`@replied`) and `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails` (`@lambda`), both under
`a-held-actor-is-reached-wherever-it-is-held`: which actor a call goes to is decided per target.

Problem: js is right for each.

```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
s = actor {
  @get = { return 5 }
}
pass = (x Anything) -> x
@build = {
  k Actor = pass(@Box)
  m = (k as @Box)(7)
  return m.get()           \ erlang, `m` typed `Box`: an error, called as a child (`bv_child_call_`); expect 7
}
@viaAnything = {
  y = pass(s)
  x = y as { get () -> (Integer) }
  return x.get() + 1       \ rust: goes out on the wire, `to: ':~s'`; expect 6 (on `main` too, uncoerced)
}
```

The front end gives both calls `to: { kind: 'value' }`; erlang takes `m` for a child by its type
(`Box__pub`), rust takes the singleton's address for another program's. The branch holds `m` as
`Actor`, its calls typed by `Box` (src/typing.js `builds`), so erlang replies; typing it `Box`, as the
note says it is, waits on this.

Expect: both reply on every target, by the `to` the front end gives
(notes/codegen-decides-nothing-2026-12-22.md), `m` typed `Box`.

Tests: `__tests__/types/a_send_needs_a_shape.test.js` takes both (a construction through a coerced class,
a singleton through `Anything`), every target.

## Closed (2026-12-29)

Split and merged: `@build` (erlang) into `erlang-a-call-on-or-in-an-instance-fails-in-three-places`, `@viaAnything` (rust) into `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails`.
