---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-reply-shapes-that-don-t-build
---
# Rust: reply shapes that don't build

Found by `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09), which builds and runs each reply shape on every target and waits on this. On `main` 0488280b. Each in a script of its own, with a handler `r` calling it.

1. A lambda local calling a lambda local, or a call of one as a function's whole value: the call
   reads the local outside its scope (`cannot find value 'q'`).
   ```brevity
   @a = {
     q = () -> 4
     w = () -> q()
     return w()
   }
   @b = {
     q = () -> 4
     q()
   }
   ```
2. A cell bound untyped: `let v: BigInt = self.state.get(…)`, a Value (`mismatched types`).
   ```brevity
   c *Integer = 1
   @a = {
     v = c
     return v
   }
   ```
3. A lambda local reading an instance's published param, bound or typed: `json!` given a block
   (`unexpected end of macro invocation`). Fixed on
   `t/erlang-a-lambda-local-reading-an-instance-s-field-replies-null` (in Review): `jsonOf`.
   ```brevity
   Box = *(n Integer, @label: Text) -> { }
   b = Box(1, label: "y")
   @a = {
     w = () -> b.label
     v = w()
     return v
   }
   ```
4. A private function replying a named call of a function value, once it's called: "rust: a
   function called inline replies nothing, which has no generation" (codegen; uncalled, it
   compiles).
   ```brevity
   f_shape = (f () -> (Integer)) -> { return k: f() }
   @r = { return f_shape(() -> 1) }
   ```

Each replies on js as written. Tests on every target.

## Done

On `t/rust-reply-shapes-that-don-t-build`.

1. **A lambda local called as a function's value:** item 1's first shape (`w = () -> q()`) builds
   alone; it failed only folded with others. The second (`q()` as the value) didn't: a handler's
   value isn't among its statements (`handlerValue`), so the walk that keeps a local function's
   binding when it's called through its value (`genRustLocals`) never saw it, and a call of one
   of no params isn't inlined (`inlineLocalCalls`). The analysis carries the function's value
   (`tailValue`, a handler's and a class's function's), walked by the rule `inlineLocalCalls`
   uses. A private function's value was right already.
2. **A cell bound untyped:** `v = c` bound the cell's Value as a BigInt. It goes the way a typed
   bind of it does (`genRustTypedAssign`), converted.
3. Fixed on `t/erlang-a-lambda-local-reading-an-instance-s-field-replies-null` (in Review).
4. **A named reply of a function value's call, called with a lambda:** a function given a lambda
   is inlined at its call, as one value (`inlinedValue`); a named reply has none. Only a function
   replying one positional value is inlined (`handleTypedAssign_ActorFnCall`); any other is
   called.
- To run item 4 as written (`f_shape(() -> 1)`), the arg check's fix from the reply-shape matrix
  ticket is here too (src/validate.js, `extractCallArgs`: an unbraced lambda arg was taken for its
  body): the same hunk as on `t/the-reply-shape-matrix-builds-through-each-target-s-compiler`.
- Tests on every target: `functions/lambda_tail_call.test.js` (of no args, through another lambda,
  in a private function and a class's function; a function value's call, named),
  `functions/reply_untyped_names.test.js` ("a bind of a cell": an Integer, a Text, in a private
  function).

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| the lambda_tail_call script (it holds `named(() -> 7)`) | js, erlang, rust | refused: `() -> 7` taken as Integer | replies |
| a lambda local called as the value, no args (handler, class's function) | rust | doesn't build (`q` unbound) | replies |
| the same, through another lambda; in a private function | rust | builds | replies |
| a named reply of a function value's call (private, given a lambda) | rust | codegen error | replies |
| a cell bound untyped (Integer, Text; handler, private) | rust | doesn't build (`mismatched types`) | replies |
| the same | js, erlang | replies | replies |

Also run: item 1 in a lambda's own body (`w = () -> { q = () -> 4; q() }`, `return w()`): js and
erlang reply, rust doesn't build on either side, by another path (the handler inlines `w`'s body).
Filed: `rust-a-lambda-s-local-function-called-as-its-value` (To Do).
