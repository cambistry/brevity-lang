---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-typed-bang-local-s-braced-tail-value-doesn-t-build
---
# Fix: rust: a typed `!` local's braced tail value doesn't build

Found working `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`
(2026-12-20), on `main` (c253f0f49).

```brevity
c *Integer = 0
put! = (x Integer) : Integer -> {
  c <- x
  return x
}
@h! = {
  g! = () : Integer -> { put!(1) }
  return g!()
}
```

Problem: rust fails codegen, "rust: a 'Reply' in a function called inline has no generation";
js and erlang compile. With `{ return put!(1) }` rust builds. A typed `!` function's last value
is its return (src/writer_body.js `settleDeclaredWriter`), but the local's tail is left as a value
the inlined call can't generate.

Expected: the tail value of a typed `!` local returns it on every target, as `return` does. A
runtime test on each.

## Done

- rust (src/codegen/rust/statements.js `handleTypedAssign_FunctionCallExpr`): a local function
  called inline takes a `Reply` as its return, as it takes a `Return`. A typed `!` function's body
  is settled to end in one (src/writer_body.js `settleDeclaredWriter`, its tail value its reply);
  the inliner left it among the statements and refused it.
- `__tests__/functions/bang.test.js`: a typed `!` local replying its last value, returned
  (`@typedTail!`, 8) and bound after a write (`@typedTailBound!`, 3). Green on js, erlang, rust and
  browser.

### Probed

Compiled on rust, erlang and js (`main` c253f0f49, the branch); run by the tests on every target.

| shape | `main` | branch |
|---|---|---|
| `g! = () : Integer -> { put!(1) }`, `return g!()` (the ticket's) | rust codegen error; js, erlang ok | ok on all |
| the same, bound (`v Integer = g!()`) | rust codegen error | ok |
| a write, then a tail call | ok | ok |
| `g! = (x Integer) : Integer -> { c <- x }` | ok | ok |
| a file-level `f! = () : Integer -> { put!(1) }` | ok | ok |
| in a class's function | ok | ok |
| a handler `@h! = () : Integer -> { put!(5) }` | ok | ok |

Not probed: a typed `!` local passed to a List function (`&g!` of a body's `!` function is refused,
`a-body-s-writing-local-function-passed-by-reference`).

## Accepted (2026-12-20), note

On js a typed `!` local whose tail is settled to a `Reply` replies self: `g! = (x Integer) : Integer
-> { c <- x }`, `v Integer = g!(4)` gives js `#<:>`, erlang and rust 4; `{ put!(1) + 1 }` the same
(main too). `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`'s js
`Reply` change in `genFunctionBodyCode` fixes it (4, 2): land after it, and add a js-reading
runtime step of a tail write and an arithmetic tail (`{ put!(1) + 1 }`) there or here.
