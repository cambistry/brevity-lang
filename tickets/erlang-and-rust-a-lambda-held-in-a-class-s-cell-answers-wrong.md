---
created: 2026-12-18
---
# Erlang and rust: a lambda held in a class's cell answers wrong

Found working `js-a-lambda-held-in-a-cell-called-errors`; the same on `main` (2bfac507).

```brevity
c *(Integer) -> (Text) = (n Integer) -> "a"
Bx = *() -> {
  e *(Integer) -> (Text) = (n Integer) -> "e"
  @run = (n Integer) -> e(n)
}
@viaClass = (n Integer) -> { return Bx().run(n) }
```

`viaClass(5)`: js `"e"` (with that ticket's branch; `ex: error` on `main`). Erlang `"a"`: the file
cell's lambda, both being `#<:@0>`; the class's arm isn't reached. Rust `ex: error` (`main` doesn't
build: the class's cell takes the lambda's body as its value).

Want: `"e"` on every target, with a runtime test beside `functions/overload_values.test.js`'s
cell cases.

Also (2026-12-18, working `rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell`):
a term's lambda in a class's cell, `Bx = *() -> { bh *H = H(fn: () -> 9); @run = { return
bh.fn() } }`, `Bx().run()`: js and erlang `9`, rust `ex: error`, on `main` and that branch.

## Found working `a-cell-typed-as-a-function-s-signature-isn-t-called` (2026-12-18)

- **Erlang:** a cell's call in a class (`k()`, `k *() -> (Integer)`) goes to the file's
  `self_send`, not the class's `child_<k>_self_send` (src/codegen/erlang/expressions.js, the
  `case is_binary(…) of true -> …self_send(…)` cell call): the file's `@0` answers. Using
  `ctx.selfSendPrefix`'s `self_send` there, as the other self-sends do, gives `1`, then `14`
  after `keep!(10)` writes `() -> n + 4`.
- **Rust:** the class's cell lambda (`#<:@0>`) gets no arm in `child_<k>_dispatch`: only its
  functions are there. The file's cell lambdas are registered before its dispatch is built
  (`_preInitLambdas`, program.js); a class's aren't.
