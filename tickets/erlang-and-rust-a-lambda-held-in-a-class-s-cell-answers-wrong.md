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
