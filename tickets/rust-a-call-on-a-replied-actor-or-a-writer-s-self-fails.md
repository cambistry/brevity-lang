---
created: 2026-12-29
---
# Fix: rust: a lambda's call on a replied actor, and a writer's forwarded self, fail

Problem: js and erlang are right for each.

```brevity
Box = () -> *{ @get = { return 2 } }
@bare = (an Anything) -> { return an }
@lambda = {
  b = Box()
  f = () -> {
    w = @bare(b)
    return w.get()                 \ goes out on the wire, to: 'box/1'; expect 2
  }
  return f()
}

n *Integer = 0
@inc! = {
  n <- n + 1
  return self
}
@viaInc! = { return @inc!() }      \ an error; expect '#<:>', ty '*'
```

From `fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong` (found working `a-reply-held-whole-is-typed-by-what-its-source-says`, 2026-12-29, on `t/every-name-and-call-has-its-type`): a singleton held as `Anything` is taken for another program's. js and erlang are right.

```brevity
s = actor {
  @get = { return 5 }
}
pass = (x Anything) -> x
@viaAnything = {
  y = pass(s)
  x = y as { get () -> (Integer) }
  return x.get() + 1       \ goes out on the wire, `to: ':~s'`; expect 6 (on `main` too, uncoerced)
}
```

The front end gives the call `to: { kind: 'value' }`; rust takes the singleton's address for another program's.

From `erlang-a-call-on-or-in-an-instance-fails-in-three-places` (2026-12-30, on
`t/a-held-actor-is-reached-wherever-it-is-held`, and on `main` 45ea535e2): an instance of this program's held as
`Anything` and coerced goes out on the wire once the file also passes a class through the same function. Alone,
`toInterface` replies `6`. js and erlang are right.

```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
pass = (x Anything) -> x
@toInterface = {
  y = pass(@Box(5))
  x = y as { get () -> (Integer) }
  return x.get() + 1       \ goes out on the wire, `to: 'box__pub/1'`; expect 6
}
@build = {
  k Actor = pass(@Box)
  m = (k as @Box)(7)
  return m.get()           \ 7
}
```

## Expect

1. **A lambda's call on an address of this program's is run here,** as the same call in a handler's body
   is, and its reply taken as its value: `w.get() + 1` is `3`, in a comparison and an interpolation too, with
   positional and named args. Another's address still goes out.
2. **A writer forwarding a reply that may be the actor itself** (`repliesSelf`, src/typing.js) replies the
   actor.

3. **A call on this program's singleton, held as `Anything` and coerced, is run here,** by the `to` the front
   end gives. `__tests__/types/a_send_needs_a_shape.test.js` takes it, every target. So is one on this program's instance,
   beside a class passed through the same function: `a_send_needs_a_shape.test.js`'s first script takes
   `@build`, which is in a script of its own there until this is fixed.

Tests: a runtime test of each on every target, 1's beside `functions/reply_untyped_names.test.js`'s "a call
on an actor replied through anything reaches it".

## Merged from

- `rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire`
- `rust-a-writer-forwarding-a-writer-s-self-errors`
- `fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong` (its rust half)

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Branches to draw on

Kept for whoever works this (the user, 2026-12-29). They are from before the tree restructure, so likely to
conflict: read them (`git diff main...origin/t/<slug>`) and take what holds, rather than rebasing. They are
deleted when this ticket lands, not before.

| Branch | Commit | Holds |
|---|---|---|
| `t/rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire` | `62e96342244a` | `__tests__/functions/reply_untyped_names.test.js`, `src/codegen/rust/expressions.js` |
