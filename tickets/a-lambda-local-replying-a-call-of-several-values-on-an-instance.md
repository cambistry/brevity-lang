---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-local-replying-a-call-of-several-values-on-an-instance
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

It extends `fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error`'s
forward of an own call in a lambda (`as_check`; landed, 994ab99a).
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

## Sent back from review (2026-12-09)

Compiled only, on the branch merged onto `main` c1b47046 and on `main`; nothing was run (the test
lock was held).

**A regression on rust.** A lambda bound to a name, given to a map by reference:

```brevity
Box = *{ @add = (k Integer) -> { return k + 2 } }
b = Box()
@go = {
  f = (x Integer) -> b.add(x)
  ys List[Integer] = List.map([1, 2], &f)
  return ys
}
```

| | js | erlang | rust |
|---|---|---|---|
| `main` | compiles | compiles | compiles |
| the branch | compiles | compiles | "rust: a map's function has no value to map to" |

`as_check` makes every lambda bound to a name with a bare call on an actor a `return` of it; the
one-value exception covers only a lambda written in the slot. One bound to a name and given by
`&f` is in a slot too.

**The ticket's shape in a class's function,** erlang, on `main` too (js compiles it on the branch):

```brevity
K = *{
  kb = Box()
  @run = {
    w = () -> kb.pair()
    return w()
  }
}
\ erlang: internal: a reply's value reached erlang codegen with no type
```

Before readying again:

1. A lambda bound to a name and given by `&f` to a map, and to a reduce, gives one value for each
   element on every target. Runtime test, every target; check js and erlang reply `[3, 4]` for the
   case above, not only that they compile.
2. The class's-function case replies `[1, 2]` on every target. Runtime test.
3. Rebase onto `main`, full suite.

Not here, noted on `one-answer-to-what-a-call-replies`: `run(&w)` with `w = () -> b.get()` (js, erlang: the internal error) and
`x Integer, y Integer = w()` with `w = () -> b.pair()` (the arity message), both on `main` too.

The branch also carries ff296250 (the note, memory and `/work` commit), which isn't this
ticket's; `rust-a-lambda-reading-a-field-of-a-term-is-unsupported` (Accepted) carries it too and
lands it.

Answered (2026-12-09):
1. A lambda bound to a name and given by `&f` (to a map, a reduce) is a function in a slot: it
   gives one value for each element, and `as_check` neither lowers its call nor forwards it.
   Runtime test, every target: the map replies `[3, 4]` (js and erlang too), a reduce `7`.
2. The class's-function case replies `[1, 2]` on every target (erlang compiles it since
   `erlang-a-class-reading-an-instance-s-cell-is-unsupported` landed). Runtime test.
3. Rebased onto `main` c1b47046, without ff296250 (it's `rust-a-lambda-reading-a-field-of-a-term-is-unsupported`'s
   to land); full suite with readying.

## Second review (2026-12-09): fixed here, not sent back

The user chose to fix it on the branch rather than send it back. Found:

| `w = () -> b.pair()` (braced too, or `{ return pr() }`), then `if n == 0 { return w() }` | `main` | branch |
|---|---|---|
| js, erlang | internal: a reply's value reached … codegen with no type | replies `[1, 2]` with no `ty` |

The same guard without a lambda (`return b.pair()`, `return pr()`) is tagged. To do:
1. The guard case replies with its `ty`, every target: a lambda forwarding a call on an instance
   or an own call, braced and bare. Runtime test.
2. Drop `ed50d19a` (`ff296250`'s copy: `rust-a-lambda-reading-a-field-of-a-term-is-unsupported`
   lands it).
3. Rebase onto `main`, full suite.

Not this ticket's, filed: `rust-a-map-of-a-named-lambda-inside-an-if-doesn-t-build` (Exterminate).
