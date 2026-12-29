---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire
---
# Fix: Rust: a call in a lambda on an actor replied through anything goes out on the wire

Found probing `erlang-a-call-on-an-actor-replied-through-anything-goes-to-null` (2026-12-18). On
`main` 2bfac507.

Problem:

```brevity
Box = *{ @get = { return 2 } }
@bare = (an Anything) -> { return an }
@lambda = {
  b = Box()
  f = () -> {
    w = @bare(b)
    return w.get()
  }
  return f()
}
```

Js and erlang reply `2`, rightly. Rust sends `{ op: 'get', to: 'box/1', fr: ':lambda:f' }` out: the
lambda's call on the value of anything holding our own instance isn't run here, as the same call in
a handler body is.

Expect: rust runs the call here and replies `2`. A test on every target, beside
`functions/reply_untyped_names.test.js`'s "a call on an actor replied through anything reaches it".

## Done

- `src/codegen/rust/expressions.js`: a call on a local holding an address, in its expression form
  (a lambda's body is inlined as one), checks the address against this program's classes, as the
  statement form does (`src/codegen/rust/statements.js`), and dispatches one of our own children in
  process (`child_dispatch`); another's address still goes out. The payload is `rustArgSlots`'s.
- `__tests__/functions/reply_untyped_names.test.js`: "a lambda's call on an actor replied through
  anything reaches it: ours, with an arg, and another's address", every target.

### Probed

Rust, generated code: whether the call checks for its own child before sending. js and erlang are
unchanged (the change is rust's codegen alone). main is `bc61bdc3`.

| Shape | main | branch |
|---|---|---|
| a lambda's call, no arg (the ticket's) | sends only | in-process check; runs: 2 |
| with a positional arg | sends only | in-process check; runs: 7 |
| with a named arg | sends only | in-process check |
| in an operand (`w.get() + 1`) | sends only | in-process check |
| a typed bind in a lambda (statement form) | in-process check | in-process check |
| a handler body's call (statement form) | in-process check | in-process check |
| another's address (`a Anything` param) | sends | sends: `op: 'get', to: 'ext'` |

Not probed: a launched call (`w.poke()...`) in a lambda (the lambda must then be named `f!`/`f.`),
a call on a cell's held address inside a lambda.

## Sent back from review (2026-12-19)

The no-arg, positional, named, two-word-class (`BoxItem`) and class's-function shapes stay in
process on rust and reply right. **A call as an operand fails** (expect `3`, as on js):

```brevity
Box = *{ @get = { return 2 } }
@bare = (an Anything) -> { return an }
@operand = {
  b = Box()
  f = () -> {
    w = @bare(b)
    return w.get() + 1
  }
  return f()
}
```

| | `main` | branch |
|---|---|---|
| rust | goes out: `op: 'get', to: 'box/2'` | `ex: error` |
| js | `3` | `3` |

The expression form's `child_dispatch` result goes to `bv_dyn_arith` raw
(`bv_dyn_arith(&bv_val(&{ … self.child_dispatch(&_to, "get", …) … }), …)`); the bare
`return w.get()` works only because its reply is packed (`BvObject::pack`). Any other direct use of
the value (a comparison, interpolation) likely fails the same way.

### Before readying again

1. The in-process call's result unwrapped to the call's value in the expression form:
   `w.get() + 1` replies `3` on rust.
2. The operand and named-arg shapes in the test, a runtime test every target.

## Closed (2026-12-29)

Merged into `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails`. Its branch `t/rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire` is kept until
that ticket lands: don't delete it.
