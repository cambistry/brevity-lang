---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-and-rust-a-lambda-held-in-a-class-s-cell-answers-wrong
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

## Done

- **Erlang:** a call through a cell (`case is_binary(…) of true -> self_send(…)`,
  src/codegen/erlang/expressions.js `genFunctionCallExpr`) sends with `ctx.selfSendPrefix`'s
  self-send, the class's `child_<k>_self_send` in a class, as its other self-sends do.
- **Rust:** `genRustChildDispatch` (src/codegen/rust/handlers.js) registers the lambdas its cells
  hold (a cell's first value, a term's field there) and takes the ones its init registered
  before its arms were built: `genRustLambdaArms` gets those indexes (`earlier`) beside the ones
  from `lambdaStart`.

Test: `__tests__/functions/overload_values.test.js`, "a class's cell holds its own lambda, beside
the file's, and one written to it; a term's lambda in a class's cell", every target: `['e', 9]`,
then `'w'` after `swap!`.

### Probed

| Shape | `main` js / erlang / rust | branch, every target |
|---|---|---|
| the ticket's: `Bx`'s `e *(Integer) -> (Text) = …` called in its function, the file's `c` beside it | js `"e"`; erlang `"a"` (the file's `@0`); rust `ex: error` | `"e"` |
| a term's lambda in a class's cell, `bh *Hf = Hf(fn: () -> 9)`, `bh.fn()` | js, erlang `9`; rust `ex: error` | `9` |
| a lambda written to the class's cell (`e <- …`), then called | not probed on main | `"w"` |
| the file's cell lambdas (`lc`, `c`), the existing cases | as on main | unchanged |

The second finding's `k()` / `keep!(10)` case belongs to `a-cell-typed-as-a-function-s-signature-isn-t-called`
(Accepted); its test lands with it.
