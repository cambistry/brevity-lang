---
created: 2026-12-09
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
