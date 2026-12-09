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
  resolver, src/return_shapes.js; `call_types`' `callShape`). In `as_check` a forwarded call on
  an instance is a reply of any shape (`anyReply`), so the call of the lambda forwards it; a
  value of no known type (`() -> a.k`, `a` Anything) is one value.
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

## Second review (2026-12-09): fixed here

Found: `w = () -> b.pair()` (braced, or `{ return pair() }`), then `if n == 0 { return w() }`,
replied `[1, 2]` with no `ty` on js and erlang (an internal error on `main`); rust didn't build it.
Fixed on the branch, not sent back (the user's call):
- A function's shapes follow a reply of a local bound whole to one call (`r Tuple = w()`, as a
  forward is lowered): `tupleCalls`, src/return_shapes.js. The guard's reply is tagged as the
  call's.
- Rust: a lambda called in a branch is bound, not taken for an inlined callsite (only a statement
  of the body itself is inlined); a Tuple bind of a call through a function value keeps the reply
  whole (src/codegen/rust/statements.js).
- `ed50d19a` dropped: `rust-a-lambda-reading-a-field-of-a-term-is-unsupported` lands it.
- Tests in `functions/forwarded_reply.test.js`, every target: from a guard bare, braced, an own
  call, in an `else if`, a class's function, a function; a tail `if` and a `return if` of `w()`.

### Probed

Each run on js, erlang and rust (`ty` checked); `main` compiled.

| Shape (`w` a lambda local) | `main` js / erlang | `main` rust | branch, every target |
|---|---|---|---|
| `w = () -> b.pair()`; `if … { return w() }`, braced too | internal error | doesn't build (`w` unbound) | `[1, 2]`, tagged |
| `w = () -> { return pair() }`, the same guard | internal error | doesn't build | `[1, 2]`, tagged |
| in an `else if` | internal error | doesn't build | `[1, 2]`, tagged |
| in a class's function | internal error | doesn't build | `[1, 2]`, tagged |
| in a file-level function `g`, `return g()` | internal error | doesn't build | `[1, 2]`, tagged |
| a guard and the tail both `return w()` | internal error | doesn't build | `[1, 2]`, tagged |
| `if (c) w() else pair()`, tail and `return if` | internal error | compiles | `[1, 2]` / `[3, 4]`, tagged |
| `w = () -> b.get()`, one value, from a guard | compiles | compiles | `[2]`, tagged |
| `w = (x Integer) -> b.add(x)`, `return w(1)` from a guard | compiles | compiles | `[3]`, tagged |
| `x Integer = w()` in a branch | compiles | compiles | `[3]` for `x + 1` |
| `v = () -> w()`, `return v()` | internal error | compiles | `[1, 2]`, tagged (js, erlang) |
| `&w` to a map and `w(1)` called | compiles | compiles | `[3, [3, 4]]` (js, erlang) |
| `g = () -> a.k`, `a Anything`; `return g()` (lambda_bound_value.test.js, landed since) | `[6]`, tagged | `[6]`, tagged | `[6]`, tagged (rust replied `[]` until `anyReply`) |
| `g = () -> a`; `f = (j Anything) -> j`, `return f(n)`; `() -> { return o.k }` from a guard and the tail; `() -> List.first(xs)` | compiles | compiles | the same code as `main`, every target (compiled, not run) |

Not probed: a lambda forwarding a call on an actor received as a param; named slots through a
lambda local in a guard. Left, on `main` too: `x, y = w()` (the arity message, on
`one-answer-to-what-a-call-replies`); `List.map(…, &w)` inside an `if` on rust
(`rust-a-map-of-a-named-lambda-inside-an-if-doesn-t-build`, Exterminate).
